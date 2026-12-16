-- Ensure cancelled Cement invoices are excluded from the Packing Plant Day Dispatches report.
-- Staging/feature branch migration; no source or operational records are changed.
DO $$
DECLARE
  v_def text;
  v_old text := E'from private.cement_dispatch_details d\n      where d.dispatch_date between v_from and v_to\n      union all\n      select c.dispatch_date,\'Clinker\'::text,sum(c.qty)::numeric(14,2)';
  v_new text := E'from private.cement_dispatch_details d\n      where d.dispatch_date between v_from and v_to\n        and not exists (select 1 from private.cancelled_dispatch_invoices x\n          where upper(btrim(replace(coalesce(x.invoice_no,\'\'),chr(160),\' \'))) = upper(btrim(replace(coalesce(d.invoice_no,\'\'),chr(160),\' \')))) )\n      union all\n      select c.dispatch_date,\'Clinker\'::text,sum(c.qty)::numeric(14,2)';
BEGIN
  v_def := pg_get_functiondef('public.get_packing_plant_integrated_report(text,date,date)'::regprocedure);
  IF length(v_def) - length(replace(v_def, v_old, '')) <> length(v_old) THEN
    RAISE EXCEPTION 'Expected exactly one Day Dispatches Cement source block; refusing to alter function';
  END IF;
  EXECUTE replace(v_def, v_old, v_new);
END $$;
