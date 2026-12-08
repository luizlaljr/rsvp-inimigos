create function public.find_admin_for_operator(p_phone text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('user_id',user_id,'login_email',login_email) from public.admins where phone=p_phone
$$;
revoke all on function public.find_admin_for_operator(text) from public,anon,authenticated;
grant execute on function public.find_admin_for_operator(text) to service_role;
