-- Complete the first-login password change without opening general Data API access.
begin;

create or replace function public.complete_initial_password_change()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise insufficient_privilege using message = 'A signed-in user is required.';
  end if;
  update public.profiles
     set must_change_password = false
   where id = v_user_id
     and is_active is true
     and must_change_password is true;
  if not found then
    if exists (select 1 from public.profiles where id=v_user_id and is_active is true and must_change_password is false) then
      return jsonb_build_object('success',true);
    end if;
    raise insufficient_privilege using message = 'Active profile or initial password-change state not found.';
  end if;
  return jsonb_build_object('success',true);
end;
$function$;

revoke all on function public.complete_initial_password_change() from public, anon;
grant execute on function public.complete_initial_password_change() to authenticated;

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
  v_must_change boolean;
  v_request_path text;
begin
  v_headers := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
  v_claims := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb);
  if v_claims ->> 'role' = 'service_role' then return; end if;

  begin
    v_user_id := nullif(v_claims ->> 'sub', '')::uuid;
    v_auth_session_id := nullif(v_claims ->> 'session_id', '')::uuid;
  exception when others then
    raise insufficient_privilege using message = 'A valid PIN-unlocked portal session is required.';
  end;
  v_request_path := coalesce(current_setting('request.path', true), '');

  select p.must_change_password into v_must_change
  from public.profiles p
  where p.id=v_user_id and p.is_active is true
    and p.role in ('admin','uploader','dispatch_uploader','weighbridge_uploader','viewer');

  if not found then
    raise insufficient_privilege using message = 'Active portal access is required.';
  end if;

  if v_must_change is true then
    if v_request_path = '/rpc/complete_initial_password_change' then
      return;
    end if;
    raise insufficient_privilege using message = 'Change your initial password before using the portal.';
  end if;

  v_token := v_headers ->> 'x-acl-app-session';
  if v_user_id is null or v_auth_session_id is null or coalesce(v_token, '') = '' then
    raise insufficient_privilege using message = 'Unlock the portal with your PIN to continue.';
  end if;

  select s.id into v_session_id
  from public.portal_app_sessions s
  where s.user_id = v_user_id
    and s.auth_session_id = v_auth_session_id
    and s.token_hash = encode(extensions.digest(v_token, 'sha256'), 'hex')
    and s.revoked_at is null
    and s.expires_at > now()
    and s.last_seen_at > now() - interval '15 minutes'
    and exists (
      select 1 from auth.sessions a
      where a.id = v_auth_session_id and a.user_id = v_user_id
        and (a.not_after is null or a.not_after > now())
    );

  if v_session_id is null then
    raise insufficient_privilege using message = 'Portal PIN session expired. Unlock again.';
  end if;
end;
$function$;

revoke all on function public.enforce_portal_pin_session() from public, anon, authenticated;
grant execute on function public.enforce_portal_pin_session() to anon, authenticated, authenticator, service_role;
notify pgrst, 'reload config';
commit;
