-- Novas confirmações são convidadas. Só uma ação autenticada do painel pode vincular um sócio.

create or replace function private.candidates(p_event uuid, p_first text, p_nick text) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(c) order by c.score desc, c.id), '[]'::jsonb)
  from (
    select 'rsvp' as kind, r.id, r.first_name, r.nickname, similarity.score,
      case when similarity.score = 1 then 'Identidade exata' else 'Grafia semelhante' end reason
    from public.rsvps r
    cross join lateral (select private.name_score(p_first,p_nick,r.first_name,r.nickname) score) similarity
    where r.event_id = p_event and r.status in ('confirmed','pending_review') and similarity.score > 0
    order by similarity.score desc,r.id limit 40
  ) c
$$;

create or replace function public.register_rsvp(p_event uuid,p_hash text,p_device uuid,p_request uuid,p_first text,p_nick text,
    p_older int,p_younger int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  e public.events := private.event_lock(p_event);
  identity text := private.identity(p_first,p_nick);
  candidates jsonb;
  exact_rsvp uuid;
  suspect boolean;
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
      suspect := jsonb_array_length(candidates) > 0;
      insert into public.rsvps(event_id,first_name,nickname,participant_type,dependents_8_plus,
        dependents_under_8,status,device_id,confirmed_at)
      values (p_event,p_first,p_nick,'guest',p_older,p_younger,
        case when suspect then 'pending_review'::public.rsvp_status else 'confirmed'::public.rsvp_status end,
        p_device,case when not suspect then statement_timestamp() end)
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

create function private.resolve_manual_member(p_event uuid, p_admin uuid, p_first text, p_nick text,
    p_type public.participant_type, p_member uuid) returns uuid
language plpgsql set search_path = '' as $$
declare
  linked public.members;
begin
  if p_type is distinct from 'member'::public.participant_type or p_member is not null then
    return p_member;
  end if;

  select * into linked from public.members
    where active and normalized_identity=private.identity(p_first,p_nick);
  if not found then
    insert into public.members(first_name,nickname) values(p_first,p_nick) returning * into linked;
    perform private.audit(p_event,p_admin,'save','member',linked.id,null,to_jsonb(linked));
  end if;
  return linked.id;
end
$$;

create or replace function public.change_dashboard(p_event uuid,p_action text,p jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.require_admin(true);
  e public.events := private.event_lock(p_event);
  saved_event public.events;
  r public.rsvps;
  saved public.rsvps;
  review public.duplicate_reviews;
  review_status text;
  item jsonb;
  review_candidates jsonb;
  p_id uuid := (p->>'id')::uuid;
  p_first text := p->>'first_name';
  p_nick text := p->>'nickname';
  p_type public.participant_type := (p->>'participant_type')::public.participant_type;
  p_member uuid := (p->>'member_id')::uuid;
  p_older int := (p->>'dependents_8_plus')::int;
  p_younger int := (p->>'dependents_under_8')::int;
begin
  case p_action
  when 'event' then
    update public.events set name=p->>'name',event_time=(p->>'event_time')::time,
      rsvp_deadline=(p->>'rsvp_deadline')::timestamptz,companion_limit=(p->>'companion_limit')::int,
      rsvp_enabled=(p->>'rsvp_enabled')::boolean,updated_at=statement_timestamp()
      where id=p_event returning * into saved_event;
    perform private.audit(p_event,actor,'configure','event',p_event,to_jsonb(e),to_jsonb(saved_event));
  when 'member' then
    perform private.change_member(p_event,actor,p);
  when 'import' then
    if jsonb_array_length(p->'rows') not between 1 and 250 then raise exception 'invalid_batch' using errcode='22023'; end if;
    for item in select value from jsonb_array_elements(p->'rows') loop
      perform private.change_member(p_event,actor,item - 'id');
    end loop;
  when 'edit', 'cancel', 'restore' then
    select * into strict r from public.rsvps where event_id=p_event and id=p_id;
    if p_action='edit' and r.status='confirmed' then
      perform private.check_quantities(e,p_older,p_younger);
      p_member := private.resolve_manual_member(p_event,actor,p_first,p_nick,p_type,p_member);
      perform private.validate_link(p_event,p_id,p_first,p_nick,p_type,p_member);
      update public.rsvps set first_name=p_first,nickname=p_nick,participant_type=p_type,member_id=p_member,
        dependents_8_plus=p_older,dependents_under_8=p_younger,updated_at=statement_timestamp()
        where id=p_id returning * into saved;
    elsif p_action='cancel' and r.status='confirmed' then
      update public.rsvps set status='cancelled',updated_at=statement_timestamp() where id=p_id returning * into saved;
    elsif p_action='restore' and r.status='cancelled' then
      perform private.check_quantities(e,r.dependents_8_plus,r.dependents_under_8);
      p_member := (select id from public.members where id=r.member_id and active);
      p_type := case when p_member is null then 'guest' else 'member' end;
      perform private.validate_link(p_event,p_id,r.first_name,r.nickname,p_type,p_member);
      select coalesce(jsonb_agg(c),'[]'::jsonb) into review_candidates
        from jsonb_array_elements(private.candidates(p_event,r.first_name,r.nickname)) c;
      update public.rsvps set
        status=case when jsonb_array_length(review_candidates)>0 then 'pending_review'::public.rsvp_status else 'confirmed'::public.rsvp_status end,
        member_id=p_member,participant_type=p_type,updated_at=statement_timestamp() where id=p_id returning * into saved;
      if saved.status='pending_review' then
        insert into public.duplicate_reviews(event_id,rsvp_id,candidates,request)
          values(p_event,p_id,review_candidates,private.public_row(saved));
      end if;
    else
      raise exception 'invalid_status' using errcode = '22023';
    end if;
    perform private.audit(p_event,actor,p_action,'rsvp',p_id,to_jsonb(r),to_jsonb(saved));
  when 'review' then
    select * into strict review from public.duplicate_reviews where event_id=p_event and id=p_id and status='open';
    if review.revision is distinct from (p->>'revision')::uuid then return 'review_required'; end if;
    if review.rsvp_id is not null then
      select * into strict r from public.rsvps where id=review.rsvp_id and status='pending_review';
    end if;
    case p->>'resolution'
    when 'approve' then
      perform private.check_quantities(e,p_older,p_younger);
      select coalesce(jsonb_agg(c),'[]'::jsonb) into review_candidates
        from jsonb_array_elements(private.candidates(p_event,p_first,p_nick)) c
        where (c->>'id')::uuid is distinct from review.rsvp_id;
      if exists (
        select from jsonb_array_elements(review_candidates) current_candidate
        where not exists (
          select from jsonb_array_elements(review.candidates) known
          where known->>'id'=current_candidate->>'id' and known->>'kind'=current_candidate->>'kind'
            and known->>'first_name'=current_candidate->>'first_name' and known->>'nickname'=current_candidate->>'nickname'
        )
      ) then
        update public.duplicate_reviews set candidates=review_candidates,revision=gen_random_uuid() where id=p_id;
        perform private.tick(p_event);
        return 'review_required';
      end if;
      p_member := private.resolve_manual_member(p_event,actor,p_first,p_nick,p_type,p_member);
      perform private.validate_link(p_event,review.rsvp_id,p_first,p_nick,p_type,p_member);
      if review.rsvp_id is null then
        insert into public.rsvps(event_id,first_name,nickname,participant_type,member_id,dependents_8_plus,
          dependents_under_8,status,device_id,confirmed_at)
          values(p_event,p_first,p_nick,p_type,p_member,p_older,p_younger,'confirmed',
            (review.request->>'device_id')::uuid,statement_timestamp()) returning * into saved;
        insert into public.rsvp_edit_credentials(rsvp_id,token_hash) values(saved.id,review.browser_hash);
      else
        update public.rsvps set first_name=p_first,nickname=p_nick,participant_type=p_type,member_id=p_member,
          dependents_8_plus=p_older,dependents_under_8=p_younger,status='confirmed',
          confirmed_at=coalesce(confirmed_at,statement_timestamp()),updated_at=statement_timestamp()
          where id=r.id returning * into saved;
      end if;
      review_status := 'approved';
      perform private.audit(p_event,actor,'approve','rsvp',saved.id,to_jsonb(r),to_jsonb(saved));
    when 'reject','merge' then
      if p->>'resolution'='merge' then
        perform private.check_quantities(e,p_older,p_younger);
        select * into strict saved from public.rsvps where event_id=p_event and id=(p->>'target_id')::uuid and status='confirmed';
        if not exists (select from jsonb_array_elements(review.candidates) c where c->>'kind'='rsvp' and c->>'id'=saved.id::text
          and c->>'first_name'=saved.first_name and c->>'nickname'=saved.nickname) then
          raise exception 'invalid_target' using errcode = '22023';
        end if;
        item := to_jsonb(saved);
        update public.rsvps set dependents_8_plus=p_older,dependents_under_8=p_younger,updated_at=statement_timestamp()
          where id=saved.id returning * into saved;
        perform private.audit(p_event,actor,'merge_quantities','rsvp',saved.id,item,to_jsonb(saved));
      end if;
      if review.rsvp_id is not null then
        update public.rsvps set status='rejected',updated_at=statement_timestamp() where id=r.id returning * into saved;
        perform private.audit(p_event,actor,'reject','rsvp',r.id,to_jsonb(r),to_jsonb(saved));
      end if;
      review_status := case when p->>'resolution'='merge' then 'merged' else 'rejected' end;
    else raise exception 'invalid_resolution' using errcode = '22023';
    end case;
    update public.duplicate_reviews set status=review_status,reviewed_by=actor,reviewed_at=statement_timestamp() where id=p_id;
    perform private.audit(p_event,actor,'review','review',p_id,jsonb_build_object('status','open'),jsonb_build_object('status',review_status));
  else raise exception 'invalid_action' using errcode = '22023';
  end case;
  perform private.tick(p_event);
  return 'updated';
end
$$;
