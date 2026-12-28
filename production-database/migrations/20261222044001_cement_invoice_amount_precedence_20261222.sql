-- Production-only correction: prefer the ERP invoice_amount field when present.
-- total_value remains independently preserved in the total_value column.
-- Historical rows are not rewritten because the original ERP source values are unavailable.

DO $migration$
DECLARE v_oid oid; v_def text; v_new text;
BEGIN
  SELECT p.oid INTO v_oid
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='save_cement_dispatch_details';

  IF v_oid IS NULL THEN
    RAISE EXCEPTION 'Production save_cement_dispatch_details function not found';
  END IF;

  v_def := pg_get_functiondef(v_oid);
  v_new := replace(
    v_def,
    'r.qty,coalesce(r.total_value,r.invoice_amount),r.taxable_value',
    'r.qty,coalesce(r.invoice_amount,r.total_value),r.taxable_value'
  );

  IF v_new = v_def THEN
    RAISE EXCEPTION 'Expected invoice amount precedence expression was not found';
  END IF;

  EXECUTE v_new;
END;
$migration$;
