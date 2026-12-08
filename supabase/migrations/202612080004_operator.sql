create function public.find_admin_for_operator(p_phone text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('user_id',user_id,'login_email',login_email) from public.admins where phone=p_phone
$$;
revoke all on function public.find_admin_for_operator(text) from public,anon,authenticated;
grant execute on function public.find_admin_for_operator(text) to service_role;

create function public.begin_admin_rotation(p_user uuid,p_phone text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  account public.admins;
  rotation uuid := gen_random_uuid();
begin
  select * into strict account from public.admins where user_id=p_user and phone=p_phone for update;
  if account.rotation_until > statement_timestamp() then
    raise exception 'rotation_in_progress' using errcode='22023';
  end if;
  perform public.manage_admin(p_user,p_phone,'',null,false);
  update public.admins set credential_version=rotation,rotation_id=rotation,
    rotation_until=statement_timestamp()+interval '5 minutes' where user_id=p_user;
  return rotation;
end
$$;

create function public.finish_admin_rotation(p_user uuid,p_rotation uuid,p_activate boolean,p_name text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare activated boolean;
begin
  update public.admins set
    active=p_activate and credential_version=p_rotation and rotation_until > statement_timestamp(),
    name=case when p_activate and credential_version=p_rotation and rotation_until > statement_timestamp()
      then p_name else name end,
    rotation_id=null,rotation_until=null
    where user_id=p_user and rotation_id=p_rotation returning active into activated;
  return coalesce(activated,false);
end
$$;

revoke all on function public.begin_admin_rotation(uuid,text),public.finish_admin_rotation(uuid,uuid,boolean,text)
  from public,anon,authenticated;
grant execute on function public.begin_admin_rotation(uuid,text),public.finish_admin_rotation(uuid,uuid,boolean,text)
  to service_role;
