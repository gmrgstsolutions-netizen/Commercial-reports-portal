-- Correct role handling for the portal PIN pre-request guard.
-- The guard is not activated here; this only prepares safe execution semantics.
begin;

create or replace function public.enforce_portal_pin_session()
returns void
language plpgsql
security definer
set search_path = ''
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

  -- Trusted Edge Functions use the service-role key server-side. Never expose that key
  -- to browsers; service_role requests must be allowed to reach their internal tables.
  if v_claims ->> 'role' = 'service_role' then
    return;
  end if;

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
    and p.role in ('admin','uploader','dispatch_uploader','weighbridge_uploader','viewer');

  if v_session_id is null then
    raise insufficient_privilege using message = 'Portal PIN session expired. Unlock again.';
  end if;
end;
$function$;

revoke all on function public.enforce_portal_pin_session() from public;
revoke all on function public.enforce_portal_pin_session() from anon, authenticated;
grant execute on function public.enforce_portal_pin_session() to anon, authenticated, authenticator, service_role;

commit;
