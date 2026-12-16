-- Align the Scrap invoice-wise report read policy with the other commercial reports.
-- The report page is available to active upload roles; this keeps the database RPC
-- authorization consistent without granting any write permission.
DO $migration$
DECLARE
  v_definition text;
  v_old text := 'p.role in (''viewer'',''admin'')';
  v_new text := 'p.role in (''viewer'',''admin'',''uploader'',''dispatch_uploader'',''weighbridge_uploader'')';
BEGIN
  SELECT pg_get_functiondef(p.oid)
    INTO v_definition
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname = 'get_scrap_invoice_wise_report_v2';

  IF v_definition IS NULL THEN
    RAISE EXCEPTION 'get_scrap_invoice_wise_report_v2 was not found';
  END IF;
  IF position(v_old in v_definition) = 0 THEN
    RAISE EXCEPTION 'Expected Scrap invoice report role clause was not found; refusing to alter function';
  END IF;

  v_definition := replace(v_definition, v_old, v_new);
  EXECUTE v_definition;
END
$migration$;