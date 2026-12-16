-- Activate server-side PIN enforcement for the isolated portal staging Data API.
-- Vercel preview branch is verified to use the staging Supabase URL and the portal
-- fetch wrapper now sends x-acl-app-session on every /rest/v1 request.
begin;
alter role authenticator set pgrst.db_pre_request = 'public.enforce_portal_pin_session';
notify pgrst, 'reload config';
commit;