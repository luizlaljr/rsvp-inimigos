alter table public.duplicate_reviews add column browser_hash text;
create index reviews_browser on public.duplicate_reviews(event_id,browser_hash) where status = 'open';

create function private.field_score(a text, b text) returns numeric
language sql immutable strict set search_path = '' as $$
  select case
    when a = b then 1.0
    when least(length(a),length(b)) < 3 then 0
    when length(a) = length(b) and exists (
      select from generate_series(1,length(a)-1) as i
      where b = left(a,i-1) || substr(a,i+1,1) || substr(a,i,1) || substr(a,i+2)
    ) then 0.90
    when least(length(a),length(b)) >= 4 and extensions.levenshtein(a,b) = 1 then 0.85
    when least(length(a),length(b)) >= 7 and extensions.levenshtein(a,b) = 2
       and extensions.similarity(a,b) >= 0.3 then 0.74
    else 0 end
$$;

create function private.name_score(first_a text, nick_a text, first_b text, nick_b text) returns numeric
language sql immutable strict set search_path = '' as $$
  select case
    when first_a = nick_b and nick_a = first_b and first_a <> nick_a then 0.86
    when least(first_score,nick_score) = 0 then 0
    when greatest(first_score,nick_score) = 1 or least(first_score,nick_score) >= 0.85
      then (first_score + nick_score) / 2
    else 0 end
  from (select
    private.field_score(private.clean(first_a),private.clean(first_b)) first_score,
    private.field_score(private.clean(nick_a),private.clean(nick_b)) nick_score) scores
$$;

create function private.candidates(p_event uuid, p_first text, p_nick text) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(c) order by c.score desc, c.kind, c.id), '[]'::jsonb)
  from (
    select *, case when score = 1 then 'Identidade exata' else 'Grafia semelhante' end reason
    from (
      select 'member' as kind, id, first_name, nickname,
        private.name_score(p_first,p_nick,first_name,nickname) score
        from public.members where active
      union all
      select 'rsvp', id, first_name, nickname,
        private.name_score(p_first,p_nick,first_name,nickname)
        from public.rsvps where event_id = p_event and status in ('confirmed','pending_review')
    ) scores where score > 0
    order by score desc,kind,id limit 40
  ) c
$$;

create function private.event_open(e public.events) returns boolean
language sql stable set search_path = '' as $$
  select e.rsvp_enabled and (e.rsvp_deadline is null or e.rsvp_deadline > statement_timestamp())
$$;

create function private.event_lock(p_event uuid) returns public.events
language plpgsql set search_path = '' as $$
declare e public.events;
begin
  -- Shared by all RSVP, member and configuration writes for the single event.
  perform pg_advisory_xact_lock(hashtextextended(p_event::text,0));
  select * into strict e from public.events where id = p_event;
  return e;
end
$$;

create function private.audit(p_event uuid, p_admin uuid, p_action text, p_kind text, p_entity uuid,
  p_previous jsonb, p_next jsonb) returns void
language sql set search_path = '' as $$
  insert into public.audit_logs(event_id,actor_type,admin_id,action,entity_type,entity_id,previous_value,new_value)
    values (p_event,case when p_admin is null then 'public' else 'admin' end,p_admin,p_action,p_kind,p_entity,
      p_previous - 'device_id' - 'browser_hash',p_next - 'device_id' - 'browser_hash')
$$;

create function private.tick(p_event uuid) returns void
language sql set search_path = '' as $$
  update public.admin_ticks set tick = gen_random_uuid() where event_id = p_event
$$;

create function private.public_row(r public.rsvps) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id',r.id,'first_name',r.first_name,'nickname',r.nickname,'status',r.status,
    'dependents_8_plus',r.dependents_8_plus,'dependents_under_8',r.dependents_under_8)
$$;

create function public.rsvp_state(p_event uuid, p_hash text default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'event', to_jsonb(e) - 'created_at' - 'updated_at' || jsonb_build_object('open',private.event_open(e)),
    'records',coalesce((select jsonb_agg(private.public_row(r) order by r.created_at)
      from public.rsvps r join public.rsvp_edit_credentials c on c.rsvp_id=r.id
      where r.event_id=e.id and c.token_hash=p_hash and c.revoked_at is null and c.expires_at > statement_timestamp()),'[]'::jsonb)
  ) from public.events e where e.id=p_event
$$;

create function private.check_quantities(e public.events, older int, younger int) returns void
language plpgsql stable set search_path = '' as $$
begin
  if older is null or younger is null or older not between 0 and e.companion_limit
      or younger not between 0 and e.companion_limit then
    raise exception 'invalid_quantity' using errcode = '22023';
  end if;
end
$$;

create function public.register_rsvp(p_event uuid,p_hash text,p_device uuid,p_request uuid,p_first text,p_nick text,
    p_older int,p_younger int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  e public.events := private.event_lock(p_event);
  identity text := private.identity(p_first,p_nick);
  candidates jsonb;
  exact_rsvp uuid;
  exact_member uuid;
  r public.rsvps;
  review_id uuid;
  previous public.rsvp_requests;
  payload jsonb := jsonb_build_object('first_name',p_first,'nickname',p_nick,
    'dependents_8_plus',p_older,'dependents_under_8',p_younger);
  result jsonb;
begin
  select * into previous from public.rsvp_requests where event_id=p_event and token_hash=p_hash and request_id=p_request;
  if found then
    if previous.payload <> payload then raise exception 'idempotency_conflict' using errcode = '22023'; end if;
    return previous.result;
  end if;
  if not private.event_open(e) then return jsonb_build_object('kind','closed'); end if;
  perform private.check_quantities(e,p_older,p_younger);
  if p_first is null or p_nick is null or length(p_first) not between 1 and 60 or length(p_nick) not between 1 and 60
      or private.clean(p_first) = '' or private.clean(p_nick) = '' or length(p_hash) <> 64 then
    raise exception 'invalid_identity' using errcode = '22023';
  end if;
  select id into exact_rsvp from public.rsvps
    where event_id=p_event and normalized_identity=identity and status in ('confirmed','pending_review');
  if exact_rsvp is not null and exists (select from public.rsvp_edit_credentials where rsvp_id=exact_rsvp
      and token_hash=p_hash and revoked_at is null and expires_at > statement_timestamp()) then
    result := jsonb_build_object('kind','authorized','id',exact_rsvp);
  else
    candidates := private.candidates(p_event,p_first,p_nick);
    select id into exact_member from public.members where normalized_identity=identity and active;
    if exact_member is not null then
      -- An exact official identity wins over similar member names, unless an RSVP also conflicts.
      select coalesce(jsonb_agg(c),'[]'::jsonb) into candidates from jsonb_array_elements(candidates) c
        where c->>'kind'='rsvp' or c->>'score'='1.0' or (c->>'id')::uuid=exact_member;
    end if;
    if exact_rsvp is null and exact_member is not null then
      select id into exact_rsvp from public.rsvps
        where event_id=p_event and member_id=exact_member and status in ('confirmed','pending_review');
      if exact_rsvp is not null and not exists (
        select from jsonb_array_elements(candidates) c where c->>'id'=exact_rsvp::text
      ) then
        candidates := candidates || (select jsonb_build_array(jsonb_build_object('kind','rsvp','id',id,
          'first_name',first_name,'nickname',nickname,'score',1,'reason','Sócio já vinculado'))
          from public.rsvps where id=exact_rsvp);
      end if;
    end if;
    if exact_rsvp is not null then
      if not exists (select from public.duplicate_reviews d where d.event_id=p_event and d.status='open'
        and d.browser_hash=p_hash and private.identity(d.request->>'first_name',d.request->>'nickname')=identity) then
        insert into public.duplicate_reviews(event_id,candidates,request,browser_hash)
          values(p_event,candidates,payload || jsonb_build_object('device_id',p_device),p_hash) returning id into review_id;
        perform private.audit(p_event,null,'duplicate_request','review',review_id,null,payload);
        perform private.tick(p_event);
      end if;
      result := jsonb_build_object('kind','existing');
    else
      insert into public.rsvps(event_id,first_name,nickname,member_id,participant_type,dependents_8_plus,
        dependents_under_8,status,device_id,confirmed_at)
      select p_event,p_first,p_nick,case when not suspect then exact_member end,
        case when not suspect then (case when exact_member is null then 'guest' else 'member' end)::public.participant_type end,
        p_older,p_younger,case when suspect then 'pending_review'::public.rsvp_status else 'confirmed'::public.rsvp_status end,
        p_device,case when not suspect then statement_timestamp() end
      from (select exists(select from jsonb_array_elements(candidates) c
        where exact_member is null or c->>'kind'='rsvp') suspect) flags
      returning * into r;
      insert into public.rsvp_edit_credentials(rsvp_id,token_hash) values(r.id,p_hash);
      if r.status='pending_review' then
        insert into public.duplicate_reviews(event_id,rsvp_id,candidates,request,browser_hash)
          values(p_event,r.id,candidates,payload,p_hash);
      end if;
      perform private.audit(p_event,null,'register','rsvp',r.id,null,to_jsonb(r));
      perform private.tick(p_event);
      result := jsonb_build_object('kind',r.status,'id',r.id);
    end if;
  end if;
  insert into public.rsvp_requests(event_id,token_hash,request_id,payload,result) values(p_event,p_hash,p_request,payload,result);
  return result;
end
$$;

create function public.edit_rsvp(p_event uuid,p_hash text,p_id uuid,p_request uuid,p_older int,p_younger int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  e public.events := private.event_lock(p_event);
  previous public.rsvps;
  saved public.rsvps;
  request_payload jsonb := jsonb_build_object('edit',p_id,'dependents_8_plus',p_older,'dependents_under_8',p_younger);
  request_log public.rsvp_requests;
  result jsonb := jsonb_build_object('kind','confirmed','id',p_id);
begin
  if not private.event_open(e) then return jsonb_build_object('kind','closed'); end if;
  perform private.check_quantities(e,p_older,p_younger);
  select r.* into previous from public.rsvps r join public.rsvp_edit_credentials c on r.id=c.rsvp_id
    where r.event_id=p_event and r.id=p_id and r.status='confirmed' and c.token_hash=p_hash
      and c.revoked_at is null and c.expires_at > statement_timestamp();
  if not found then raise exception 'edit_denied' using errcode = '42501'; end if;
  select * into request_log from public.rsvp_requests where event_id=p_event and token_hash=p_hash and request_id=p_request;
  if found then
    if request_log.payload <> request_payload then raise exception 'idempotency_conflict' using errcode = '22023'; end if;
    return request_log.result;
  end if;
  if (previous.dependents_8_plus,previous.dependents_under_8) is distinct from (p_older,p_younger) then
    update public.rsvps set dependents_8_plus=p_older,dependents_under_8=p_younger,updated_at=statement_timestamp()
      where id=p_id returning * into saved;
    perform private.audit(p_event,null,'edit_quantities','rsvp',p_id,to_jsonb(previous),to_jsonb(saved));
    perform private.tick(p_event);
  end if;
  insert into public.rsvp_requests(event_id,token_hash,request_id,payload,result)
    values(p_event,p_hash,p_request,request_payload,result);
  return result;
end
$$;

revoke all on function public.rsvp_state(uuid,text), public.register_rsvp(uuid,text,uuid,uuid,text,text,int,int),
  public.edit_rsvp(uuid,text,uuid,uuid,int,int) from public,anon,authenticated;
grant execute on function public.rsvp_state(uuid,text), public.register_rsvp(uuid,text,uuid,uuid,text,text,int,int),
  public.edit_rsvp(uuid,text,uuid,uuid,int,int) to service_role;
