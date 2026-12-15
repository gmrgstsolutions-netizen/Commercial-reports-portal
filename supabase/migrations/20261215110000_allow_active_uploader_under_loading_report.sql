-- STAGING ONLY: align the Dispatch Under Loading report with active uploader access.
-- This is a read-only report permission change. It does not grant data-write access.
DO $migration$
DECLARE
  v_oid oid;
  v_definition text;
  v_updated text;
BEGIN
  SELECT p.oid INTO v_oid
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public'
    AND p.proname='get_under_loading_report'
    AND pg_get_function_identity_arguments(p.oid)='p_date date';

  IF v_oid IS NULL THEN
    RAISE EXCEPTION 'Expected public.get_under_loading_report(date) function not found';
  END IF;

  v_definition := pg_get_functiondef(v_oid);
  v_updated := replace(
    v_definition,
    'role IN (''viewer'', ''admin'')',
    'role IN (''viewer'', ''admin'', ''uploader'', ''dispatch_uploader'', ''weighbridge_uploader'')'
  );

  IF v_updated = v_definition THEN
    IF v_definition NOT ILIKE '%role IN (''viewer'', ''admin'', ''uploader'', ''dispatch_uploader'', ''weighbridge_uploader'')%' THEN
      RAISE EXCEPTION 'Expected Under Loading report role gate not found; refusing to apply an unverified replacement';
    END IF;
  END IF;

  EXECUTE v_updated;
END
$migration$;
