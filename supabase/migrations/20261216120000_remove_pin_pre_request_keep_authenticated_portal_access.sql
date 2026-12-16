-- Remove the legacy PIN-session gate from the staging API pre-request hook.
-- Preserve authenticated-session validation, active portal role checks, and
-- the initial-password-change restriction. No PIN token or portal_app_sessions
-- row is required after this migration.

CREATE OR REPLACE FUNCTION public.enforce_portal_auth_session()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_claims jsonb;
  v_user_id uuid;
  v_auth_session_id uuid;
  v_must_change boolean;
  v_request_path text;
  v_request_method text;
BEGIN
  v_claims := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb);
  IF v_claims ->> 'role' = 'service_role' THEN
    RETURN;
  END IF;

  BEGIN
    v_user_id := nullif(v_claims ->> 'sub', '')::uuid;
    v_auth_session_id := nullif(v_claims ->> 'session_id', '')::uuid;
  EXCEPTION WHEN others THEN
    RAISE insufficient_privilege USING MESSAGE = 'A valid authenticated portal session is required.';
  END;

  IF v_user_id IS NULL OR v_auth_session_id IS NULL THEN
    RAISE insufficient_privilege USING MESSAGE = 'A valid authenticated portal session is required.';
  END IF;

  v_request_path := coalesce(current_setting('request.path', true), '');
  v_request_method := upper(coalesce(current_setting('request.method', true), ''));

  SELECT p.must_change_password
    INTO v_must_change
  FROM public.profiles p
  WHERE p.id = v_user_id
    AND p.is_active IS TRUE
    AND p.role IN ('admin','uploader','dispatch_uploader','weighbridge_uploader','viewer');

  IF NOT FOUND THEN
    RAISE insufficient_privilege USING MESSAGE = 'Active portal access is required.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM auth.sessions a
    WHERE a.id = v_auth_session_id
      AND a.user_id = v_user_id
      AND (a.not_after IS NULL OR a.not_after > now())
  ) THEN
    RAISE insufficient_privilege USING MESSAGE = 'Your authenticated portal session is no longer valid. Sign in again.';
  END IF;

  IF v_must_change IS TRUE THEN
    IF v_request_path = '/rpc/complete_initial_password_change' THEN
      RETURN;
    END IF;
    IF v_request_path = '/profiles' AND v_request_method = 'GET' THEN
      RETURN;
    END IF;
    RAISE insufficient_privilege USING MESSAGE = 'Change your initial password before using the portal.';
  END IF;
END;
$function$;

ALTER ROLE authenticator SET pgrst.db_pre_request = 'public.enforce_portal_auth_session';
NOTIFY pgrst, 'reload config';
