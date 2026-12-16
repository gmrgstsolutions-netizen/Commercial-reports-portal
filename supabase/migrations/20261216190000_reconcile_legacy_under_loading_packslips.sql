DO $migration$
DECLARE
  v_definition text;
  v_old text := $old$
      AND NOT EXISTS (
        SELECT 1 FROM private.cancelled_dispatch_invoices c
        WHERE upper(btrim(replace(coalesce(c.invoice_no, ''),chr(160),' ')))
          = upper(btrim(replace(coalesce(source_ref, ''),chr(160),' ')))
      )
$old$;
  v_new text := $new$
      -- Legacy source_ref is a Packslip number, not an invoice number.
      -- Exclude Packslips already invoiced in Cement or Clinker, and map
      -- cancelled invoice numbers back to their Packslip before filtering.
      AND NOT EXISTS (
        SELECT 1 FROM private.cement_dispatch_details completed_cement
        WHERE upper(regexp_replace(btrim(replace(coalesce(completed_cement.packslip_no,''),chr(160),' ')), '[[:space:]]+', '', 'g'))
          = upper(regexp_replace(btrim(replace(coalesce(source_ref,''),chr(160),' ')), '[[:space:]]+', '', 'g'))
      )
      AND NOT EXISTS (
        SELECT 1 FROM private.clinker_dispatch_source_rows completed_clinker
        WHERE upper(regexp_replace(btrim(replace(coalesce(completed_clinker.source_payload->>'Packslipno',completed_clinker.source_payload->>'Packslip No',completed_clinker.source_payload->>'Pack Slip No',''),chr(160),' ')), '[[:space:]]+', '', 'g'))
          = upper(regexp_replace(btrim(replace(coalesce(source_ref,''),chr(160),' ')), '[[:space:]]+', '', 'g'))
      )
      AND NOT EXISTS (
        SELECT 1
        FROM private.cement_dispatch_details cancelled_cement
        JOIN private.cancelled_dispatch_invoices cancelled
          ON upper(btrim(replace(coalesce(cancelled.invoice_no,''),chr(160),' ')))
           = upper(btrim(replace(coalesce(cancelled_cement.invoice_no,''),chr(160),' ')))
        WHERE upper(regexp_replace(btrim(replace(coalesce(cancelled_cement.packslip_no,''),chr(160),' ')), '[[:space:]]+', '', 'g'))
          = upper(regexp_replace(btrim(replace(coalesce(source_ref,''),chr(160),' ')), '[[:space:]]+', '', 'g'))
      )
      AND NOT EXISTS (
        SELECT 1
        FROM private.clinker_dispatch_source_rows cancelled_clinker
        JOIN private.cancelled_dispatch_invoices cancelled
          ON upper(btrim(replace(coalesce(cancelled.invoice_no,''),chr(160),' ')))
           = upper(btrim(replace(coalesce(cancelled_clinker.invoice_no,''),chr(160),' ')))
        WHERE upper(regexp_replace(btrim(replace(coalesce(cancelled_clinker.source_payload->>'Packslipno',cancelled_clinker.source_payload->>'Packslip No',cancelled_clinker.source_payload->>'Pack Slip No',''),chr(160),' ')), '[[:space:]]+', '', 'g'))
          = upper(regexp_replace(btrim(replace(coalesce(source_ref,''),chr(160),' ')), '[[:space:]]+', '', 'g'))
      )
$new$;
BEGIN
  v_definition := pg_get_functiondef('public.get_under_loading_report(date)'::regprocedure);

  IF position('completed_cement.packslip_no' IN v_definition) > 0
     AND position('cancelled_clinker.source_payload' IN v_definition) > 0 THEN
    RETURN;
  END IF;

  IF position(v_old IN v_definition) = 0 THEN
    RAISE EXCEPTION 'Expected legacy Under Loading cancellation filter was not found; no function change made';
  END IF;

  EXECUTE replace(v_definition, v_old, v_new);
END
$migration$;
