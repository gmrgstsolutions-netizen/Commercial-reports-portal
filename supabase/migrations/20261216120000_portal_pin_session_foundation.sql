-- Portal-only PIN sessions. STAGING deployment only.
-- This migration prepares enforcement but deliberately does NOT enable the global
-- PostgREST pre-request hook. Enable only after the portal client sends the header.
begin;

create table if not exists public.portal_pin_credentials (
  user_id uuid primary key references auth.users(id) on delete cascade,
  pin_salt text not null,
  pin_hash text not null,
  hash_iterations integer not null default 310000 check (hash_iterations >= 200000),
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.portal_app_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  auth_session_id uuid not null,
  token_hash text not null unique,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  user_agent text
);

create index if not exists portal_app_sessions_user_active_idx
  on public.portal_app_sessions(user_id, last_seen_at desc)
  where revoked_at is null;

alter table public.portal_pin_credentials enable row level security;
alter table public.portal_app_sessions enable row level security;

revoke all privileges on table public.portal_pin_credentials, public.portal_app_sessions
  from public, anon, authenticated;
grant all privileges on table public.portal_pin_credentials, public.portal_app_sessions to service_role;

create or replace function public.enforce_portal_pin_session()
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, extensions
as $function$
declare
  v_headers jsonb;
  v_claims jsonb;
  v_token text;
  v_user_id uuid;
  v_auth_session_id uuid;
  v_session_id uuid;
begin
  v_headers := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
  v_claims := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb);
  v_token := v_headers ->> 'x-acl-app-session';

  begin
    v_user_id := nullif(v_claims ->> 'sub', '')::uuid;
    v_auth_session_id := nullif(v_claims ->> 'session_id', '')::uuid;
  exception when others then
    raise insufficient_privilege using message = 'A valid PIN-unlocked portal session is required.';
  end;

  if v_user_id is null or v_auth_session_id is null or coalesce(v_token, '') = '' then
    raise insufficient_privilege using message = 'Unlock the portal with your PIN to continue.';
  end if;

  select s.id into v_session_id
  from public.portal_app_sessions s
  join public.profiles p on p.id = s.user_id
  where s.user_id = v_user_id
    and s.auth_session_id = v_auth_session_id
    and s.token_hash = encode(extensions.digest(v_token, 'sha256'), 'hex')
    and s.revoked_at is null
    and s.expires_at > now()
    and s.last_seen_at > now() - interval '15 minutes'
    and p.is_active is true
    and p.role in ('admin','uploader','dispatch_uploader','weighbridge_uploader','viewer')
  ;

  if v_session_id is null then
    raise insufficient_privilege using message = 'Portal PIN session expired. Unlock again.';
  end if;
end;
$function$;

revoke all on function public.enforce_portal_pin_session() from public, anon, authenticated;
grant execute on function public.enforce_portal_pin_session() to authenticator, service_role;


create or replace function public.record_portal_pin_failure(p_user_id uuid)
returns table(failed_attempts integer, locked_until timestamptz)
language plpgsql
security definer
set search_path = ''
as $function$
begin
  return query
  update public.portal_pin_credentials c
     set failed_attempts = case when c.failed_attempts + 1 >= 5 then 0 else c.failed_attempts + 1 end,
         locked_until = case when c.failed_attempts + 1 >= 5 then now() + interval '15 minutes' else null end,
         updated_at = now()
   where c.user_id = p_user_id
  returning c.failed_attempts, c.locked_until;
end;
$function$;

revoke all on function public.record_portal_pin_failure(uuid) from public, anon, authenticated;
grant execute on function public.record_portal_pin_failure(uuid) to service_role;

comment on table public.portal_pin_credentials is
  'Portal-only PIN verifier. PBKDF2 hash and salt; never expose through user Data API.';
comment on table public.portal_app_sessions is
  'Portal-only opaque PIN unlock sessions, bound to Auth JWT session_id with 15-minute inactivity expiry.';
comment on function public.enforce_portal_pin_session() is
  'PostgREST pre-request guard. Prepared for staging; not activated by this migration.';

commit;
