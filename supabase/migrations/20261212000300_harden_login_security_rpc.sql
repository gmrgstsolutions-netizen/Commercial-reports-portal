-- Staging-only hardening: login lockout counters are called by the trusted Edge Functions
-- using the staging service-role key. They must not be callable directly by signed-in clients.
revoke execute on function public.record_app_login_failure(uuid) from authenticated;
revoke execute on function public.reset_app_login_security(uuid) from authenticated;
