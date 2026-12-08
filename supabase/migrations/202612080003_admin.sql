create function public.dashboard(p_event uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  perform private.require_admin();
  with records as materialized (select * from public.rsvps where event_id=p_event),
  totals as (
    select count(*) filter (where participant_type='member') s,
      count(*) filter (where participant_type='guest') c,
      coalesce(sum(dependents_8_plus) filter (where participant_type='member'),0) ds,
      coalesce(sum(dependents_8_plus) filter (where participant_type='guest'),0) dc,
      coalesce(sum(dependents_under_8) filter (where participant_type='member'),0) ms,
      coalesce(sum(dependents_under_8) filter (where participant_type='guest'),0) mc
    from records where status='confirmed'
  )
  select jsonb_build_object(
    'event',to_jsonb(e) || jsonb_build_object('open',private.event_open(e)),
    'counts',to_jsonb(t) || jsonb_build_object('total',s+c+ds+dc+ms+mc,'confirmations',s+c,'older',s+c+ds+dc,
      'younger',ms+mc,'member_party',s+ds+ms,'guest_party',c+dc+mc),
    'records',coalesce((select jsonb_agg(to_jsonb(r)-'device_id' order by created_at) from records r),'[]'::jsonb),
    'reviews',coalesce((select jsonb_agg(to_jsonb(d)-'browser_hash'-'request' ||
      jsonb_build_object('request',d.request-'device_id') order by created_at)
      from public.duplicate_reviews d where d.event_id=e.id and d.status='open'),'[]'::jsonb),
    'members',coalesce((select jsonb_agg(to_jsonb(m) order by normalized_identity) from public.members m),'[]'::jsonb)
  ) into result from public.events e cross join totals t where e.id=p_event;
  return result;
end
$$;

create function private.validate_link(p_event uuid,p_id uuid,p_first text,p_nick text,
    p_type public.participant_type,p_member uuid) returns void
language plpgsql set search_path = '' as $$
begin
  if exists (select from public.rsvps where event_id=p_event and id is distinct from p_id
      and status in ('confirmed','pending_review') and
      (normalized_identity=private.identity(p_first,p_nick) or member_id=p_member)) then
    raise exception 'active_conflict' using errcode = '23505';
  end if;
  if p_type is null or (p_type='member' and not exists(select from public.members where id=p_member and active))
      or (p_type='guest' and p_member is not null) then
    raise exception 'invalid_classification' using errcode = '22023';
  end if;
end
$$;

create function private.change_member(p_event uuid, p_admin uuid, p jsonb) returns void
language plpgsql set search_path = '' as $$
declare m public.members;
  saved public.members;
  linked public.rsvps;
  changed public.rsvps;
begin
  if p->>'id' is null then
    insert into public.members(first_name,nickname,active)
      values (p->>'first_name',p->>'nickname',coalesce((p->>'active')::boolean,true)) returning * into saved;
  else
    select * into strict m from public.members where id=(p->>'id')::uuid;
    update public.members set first_name=p->>'first_name',nickname=p->>'nickname',
      active=(p->>'active')::boolean,updated_at=statement_timestamp() where id=m.id returning * into saved;
  end if;
  perform private.audit(p_event,p_admin,'save','member',saved.id,to_jsonb(m),to_jsonb(saved));
  if m.active and not saved.active then
    for linked in select * from public.rsvps where event_id=p_event and member_id=saved.id and status='confirmed' loop
      update public.rsvps set member_id=null,participant_type='guest',updated_at=statement_timestamp()
        where id=linked.id returning * into changed;
      perform private.audit(p_event,p_admin,'member_inactivated','rsvp',linked.id,to_jsonb(linked),to_jsonb(changed));
    end loop;
  end if;
end
$$;

create function public.change_dashboard(p_event uuid,p_action text,p jsonb) returns text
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
        from jsonb_array_elements(private.candidates(p_event,r.first_name,r.nickname)) c
        where c->>'kind' <> 'member' or (c->>'id')::uuid is distinct from p_member;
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
      perform private.validate_link(p_event,review.rsvp_id,p_first,p_nick,p_type,p_member);
      select coalesce(jsonb_agg(c),'[]'::jsonb) into review_candidates
        from jsonb_array_elements(private.candidates(p_event,p_first,p_nick)) c
        where (c->>'id')::uuid is distinct from review.rsvp_id
          and (c->>'kind' <> 'member' or (c->>'id')::uuid is distinct from p_member);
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

revoke all on function public.dashboard(uuid),public.change_dashboard(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.dashboard(uuid),public.change_dashboard(uuid,text,jsonb) to authenticated;
