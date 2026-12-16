-- Harden cancellation exclusion in legacy fallback report paths.
-- Changes function definitions only; no operational records are modified.
DO $$
DECLARE
  v_def text;
  v_old text;
  v_new text;
BEGIN
  v_def := pg_get_functiondef('private.clinker_customer_report_data(date)'::regprocedure);
  v_old := 'and not exists(select 1 from private.cancelled_dispatch_invoices c where upper(btrim(replace(coalesce(c.invoice_no,''''),
    chr(160),'' ''))) = upper(btrim(replace(coalesce(s.source_ref,''''),chr(160),'' ''))))';
  v_new := 'and not exists(select 1 from private.cancelled_dispatch_invoices c where upper(btrim(replace(coalesce(c.invoice_no,''''),
    chr(160),'' ''))) = upper(btrim(replace(coalesce(nullif(btrim(s.source_ref),''''),d.invoice_no,''''),chr(160),'' ''))))';
  IF position(v_old in v_def)=0 THEN
    RAISE EXCEPTION 'Clinker customer report cancellation predicate not found; refusing change';
  END IF;
  EXECUTE replace(v_def,v_old,v_new);

  v_def := pg_get_functiondef('public.get_under_loading_report(date)'::regprocedure);
  v_old := 'AND report_date = (SELECT report_date FROM latest_file)';
  v_new := 'AND report_date = (SELECT report_date FROM latest_file)
      AND NOT EXISTS (
        SELECT 1 FROM private.cancelled_dispatch_invoices c
        WHERE upper(btrim(replace(coalesce(c.invoice_no, ''''),chr(160),'' '')))
          = upper(btrim(replace(coalesce(source_ref, ''''),chr(160),'' '')))
      )';
  IF position(v_old in v_def)=0 THEN
    RAISE EXCEPTION 'Under Loading legacy fallback date predicate not found; refusing change';
  END IF;
  EXECUTE replace(v_def,v_old,v_new);
END $$;
