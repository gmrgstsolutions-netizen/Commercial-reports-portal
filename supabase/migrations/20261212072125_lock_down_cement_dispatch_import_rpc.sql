-- Restrict the source-archiving Cement import RPC to authenticated callers.
-- The function itself also validates active profile role (admin/dispatch_uploader/uploader).
REVOKE ALL ON FUNCTION public.save_cement_dispatch_import(jsonb, jsonb)
  FROM PUBLIC, anon, service_role;

GRANT EXECUTE ON FUNCTION public.save_cement_dispatch_import(jsonb, jsonb)
  TO authenticated;
