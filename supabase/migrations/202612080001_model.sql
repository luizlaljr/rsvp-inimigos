create schema if not exists private;
revoke all on schema private from public;
create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm with schema extensions;
create extension if not exists fuzzystrmatch with schema extensions;

create function private.clean(value text) returns text
language sql immutable strict set search_path = '' as $$
  select btrim(regexp_replace(lower(extensions.unaccent('extensions.unaccent'::regdictionary, normalize(value, NFKC))), '[^[:alnum:]]+', ' ', 'g'))
$$;

create function private.identity(first_name text, nickname text) returns text
language sql immutable strict set search_path = '' as $$
  select private.clean(first_name) || ':' || private.clean(nickname)
$$;

create table public.events (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 100),
  event_date date not null,
  event_time time,
  address text not null,
  latitude numeric not null,
  longitude numeric not null,
  rsvp_deadline timestamptz,
  rsvp_enabled boolean not null default true,
  companion_limit int not null default 12 check (companion_limit between 1 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
insert into public.events (id, name, event_date, address, latitude, longitude, rsvp_enabled)
values ('38bb0f48-09ca-45b1-a8cb-ad19d4723bbb', 'Encontro Inimigos da Bebida', '2026-12-19',
  'Estrada do Mazomba, nº 1490, esquina com a Rua Safira, Itaguaí – RJ', -22.852596282958984, -43.827816009521484, false);

create table public.members (
  id uuid primary key default gen_random_uuid(),
  first_name text not null check (length(first_name) between 1 and 60 and private.clean(first_name) <> ''),
  nickname text not null check (length(nickname) between 1 and 60 and private.clean(nickname) <> ''),
  normalized_identity text generated always as (private.identity(first_name,nickname)) stored,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index members_active_identity on public.members(normalized_identity) where active;

create type public.participant_type as enum ('member', 'guest');
create type public.rsvp_status as enum ('pending_review', 'confirmed', 'cancelled', 'rejected');

create table public.rsvps (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events,
  first_name text not null check (length(first_name) between 1 and 60 and private.clean(first_name) <> ''),
  nickname text not null check (length(nickname) between 1 and 60 and private.clean(nickname) <> ''),
  normalized_identity text generated always as (private.identity(first_name,nickname)) stored,
  member_id uuid references public.members,
  participant_type public.participant_type,
  dependents_8_plus int not null check (dependents_8_plus between 0 and 100),
  dependents_under_8 int not null check (dependents_under_8 between 0 and 100),
  status public.rsvp_status not null,
  device_id uuid not null,
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((member_id is not null) = (participant_type is not distinct from 'member'::public.participant_type)),
  check (status <> 'confirmed' or (participant_type is not null and confirmed_at is not null))
);
create unique index rsvps_active_identity on public.rsvps(event_id, normalized_identity) where status in ('confirmed','pending_review');
create unique index rsvps_active_member on public.rsvps(event_id, member_id) where status in ('confirmed','pending_review') and member_id is not null;
create index rsvps_event on public.rsvps(event_id);

create table public.rsvp_edit_credentials (
  rsvp_id uuid primary key references public.rsvps,
  token_hash text not null check (length(token_hash) = 64),
  expires_at timestamptz not null default now() + interval '180 days',
  revoked_at timestamptz
);
create index rsvp_edit_browser on public.rsvp_edit_credentials(token_hash);

create table public.admins (
  user_id uuid primary key references auth.users,
  phone text not null unique check (phone ~ '^\+55[0-9]{10,11}$'),
  login_email text unique,
  name text not null,
  active boolean not null default true,
  last_login_at timestamptz,
  credential_version uuid not null default gen_random_uuid(),
  rotation_id uuid,
  rotation_until timestamptz,
  created_at timestamptz not null default now()
);
create table public.admin_sessions (
  session_id uuid primary key,
  user_id uuid not null references public.admins,
  authenticated_at timestamptz not null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  check (expires_at = authenticated_at + interval '360 hours')
);
create index admin_sessions_user on public.admin_sessions(user_id);

create table public.duplicate_reviews (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events,
  rsvp_id uuid references public.rsvps,
  candidates jsonb not null,
  request jsonb not null,
  revision uuid not null default gen_random_uuid(),
  status text not null default 'open' check (status in ('open','approved','rejected','merged')),
  reviewed_by uuid references public.admins,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index one_open_review on public.duplicate_reviews(rsvp_id) where status = 'open';
create index open_reviews_event on public.duplicate_reviews(event_id) where status = 'open';

create table public.rsvp_requests (
  event_id uuid not null references public.events,
  token_hash text not null,
  request_id uuid not null,
  payload jsonb not null,
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key(event_id, token_hash, request_id)
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events,
  actor_type text not null check (actor_type in ('public','admin','operator')),
  admin_id uuid references public.admins,
  action text not null,
  entity_type text not null,
  entity_id uuid not null,
  previous_value jsonb,
  new_value jsonb,
  created_at timestamptz not null default now()
);

-- Tick carries no counts, names, or RSVP identifiers.
create table public.admin_ticks (
  event_id uuid primary key references public.events,
  tick uuid not null default gen_random_uuid()
);
insert into public.admin_ticks(event_id) select id from public.events;
alter publication supabase_realtime add table public.admin_ticks;

create table public.rate_limits (
  scope text not null,
  subject text not null,
  bucket timestamptz not null,
  hits int not null,
  primary key(scope, subject, bucket)
);
create index rate_limits_bucket on public.rate_limits(bucket);

do $$
declare table_name text;
begin
  foreach table_name in array array['events','members','rsvps','admins','admin_sessions','rsvp_edit_credentials',
    'rsvp_requests','duplicate_reviews','audit_logs','admin_ticks','rate_limits']
  loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on table public.%I from public, anon, authenticated, service_role', table_name);
  end loop;
end
$$;
grant select on public.admin_ticks to authenticated;

create function public.admin_allowed() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.admin_sessions s join public.admins a using (user_id)
    where a.user_id = auth.uid() and a.active
      and s.session_id::text = auth.jwt()->>'session_id'
      and s.expires_at > statement_timestamp() and s.revoked_at is null
  )
$$;
create policy active_admin_ticks on public.admin_ticks to authenticated using (public.admin_allowed());
revoke all on function public.admin_allowed() from public, anon, authenticated;
grant execute on function public.admin_allowed() to authenticated;

create function private.require_admin(write_access boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
begin
  if write_access then
    perform from public.admins where user_id = auth.uid() for share;
    perform from public.admin_sessions where session_id::text = auth.jwt()->>'session_id' for share;
  end if;
  if not public.admin_allowed() then raise exception 'session_denied' using errcode = '42501'; end if;
  return auth.uid();
end
$$;

create function public.open_admin_session(p_user uuid, p_session uuid, p_version uuid) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare at timestamptz := statement_timestamp();
begin
  perform from public.admins where user_id = p_user and active and credential_version = p_version for update;
  if not found then raise exception 'session_denied' using errcode = '42501'; end if;
  insert into public.admin_sessions(session_id,user_id,authenticated_at,expires_at)
    values (p_session,p_user,at,at + interval '360 hours');
  update public.admins set last_login_at = at where user_id = p_user;
  return at + interval '360 hours';
end
$$;

create function public.find_admin(p_phone text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('user_id',user_id,'login_email',login_email,'credential_version',credential_version)
    from public.admins where phone = p_phone and active
$$;

create function public.admin_session() returns timestamptz
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select expires_at from public.admin_sessions where session_id::text = auth.jwt()->>'session_id');
end
$$;

create function public.close_admin_session() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform from public.admins where user_id = auth.uid() and active for share;
  if not found then raise exception 'session_denied' using errcode = '42501'; end if;
  update public.admin_sessions set revoked_at = statement_timestamp()
    where user_id=auth.uid() and session_id::text=auth.jwt()->>'session_id'
      and revoked_at is null and expires_at > statement_timestamp();
  if not found then raise exception 'session_denied' using errcode = '42501'; end if;
end
$$;

create function public.manage_admin(p_user uuid, p_phone text, p_name text, p_email text, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_active then
    insert into public.admins(user_id, phone, name, login_email)
      values (p_user,p_phone,p_name,p_email);
  else
    update public.admins set active = false, credential_version=gen_random_uuid() where phone = p_phone;
    update public.admin_sessions set revoked_at = statement_timestamp()
      where user_id = (select user_id from public.admins where phone = p_phone) and revoked_at is null;
    update public.admin_ticks set tick = gen_random_uuid()
      where event_id = '38bb0f48-09ca-45b1-a8cb-ad19d4723bbb';
  end if;
end
$$;

create function public.hit_limit(p_scope text, p_key text, p_limit int, p_window int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare current_hits int;
begin
  insert into public.rate_limits as limits values
    (p_scope,p_key,date_bin(make_interval(secs => p_window),statement_timestamp(),'2000-01-01'::timestamptz),1)
    on conflict(scope,subject,bucket) do update set hits = least(limits.hits + 1,p_limit+1)
    returning hits into current_hits;
  if random() < 0.01 then delete from public.rate_limits where bucket < now() - interval '1 day'; end if;
  return current_hits <= p_limit;
end
$$;

revoke all on function public.open_admin_session(uuid,uuid,uuid), public.find_admin(text),
  public.manage_admin(uuid,text,text,text,boolean), public.hit_limit(text,text,int,int) from public,anon,authenticated;
grant execute on function public.open_admin_session(uuid,uuid,uuid), public.find_admin(text),
  public.manage_admin(uuid,text,text,text,boolean), public.hit_limit(text,text,int,int) to service_role;
revoke all on function public.admin_session(), public.close_admin_session() from public,anon,authenticated;
grant execute on function public.admin_session(), public.close_admin_session() to authenticated;
