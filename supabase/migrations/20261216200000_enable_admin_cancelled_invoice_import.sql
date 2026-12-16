-- Cancellation import is append/update by normalized invoice number.
-- Only active administrators may call the SECURITY DEFINER writer.
CREATE UNIQUE INDEX IF NOT EXISTS cancelled_dispatch_invoice_normalized_uidx
ON private.cancelled_dispatch_invoices
((upper(regexp_replace(btrim(replace(invoice_no, chr(160), ' ')), '[[:space:]]+', '', 'g'))));

CREATE OR REPLACE FUNCTION public.save_cancelled_dispatch_invoices(p_rows jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog','public','private'
AS $function$
DECLARE
  v_count integer;
  v_saved integer;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id=(SELECT auth.uid()) AND p.is_active AND p.role='admin'
  ) THEN
    RAISE EXCEPTION 'Active administrator access required for cancelled invoice uploads';
  END IF;

  IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Cancelled invoice rows must be an array';
  END IF;
  v_count := jsonb_array_length(p_rows);
  IF v_count NOT BETWEEN 1 AND 10000 THEN
    RAISE EXCEPTION 'Cancelled invoice workbook must contain between 1 and 10,000 valid rows';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_to_recordset(p_rows) AS r(invoice_no text,invoice_date date,invoice_type text)
    WHERE NULLIF(btrim(replace(coalesce(r.invoice_no,''),chr(160),' ')),'') IS NULL
       OR r.invoice_date IS NULL
  ) THEN
    RAISE EXCEPTION 'Each cancelled invoice row requires an invoice number and valid invoice date';
  END IF;

  IF EXISTS (
    SELECT upper(regexp_replace(btrim(replace(invoice_no,chr(160),' ')),'[[:space:]]+','','g'))
    FROM jsonb_to_recordset(p_rows) AS r(invoice_no text)
    GROUP BY 1 HAVING count(*)>1
  ) THEN
    RAISE EXCEPTION 'Duplicate normalized invoice numbers exist within the cancellation workbook';
  END IF;

  INSERT INTO private.cancelled_dispatch_invoices(invoice_no,invoice_date,invoice_type,uploaded_at,uploaded_by)
  SELECT btrim(replace(r.invoice_no,chr(160),' ')),r.invoice_date,coalesce(nullif(btrim(r.invoice_type),''),''),now(),(SELECT auth.uid())
  FROM jsonb_to_recordset(p_rows) AS r(invoice_no text,invoice_date date,invoice_type text)
  ON CONFLICT ((upper(regexp_replace(btrim(replace(invoice_no,chr(160),' ')),'[[:space:]]+','','g'))))
  DO UPDATE SET
    invoice_date=EXCLUDED.invoice_date,
    invoice_type=EXCLUDED.invoice_type,
    uploaded_at=now(),
    uploaded_by=(SELECT auth.uid());

  GET DIAGNOSTICS v_saved=ROW_COUNT;
  RETURN jsonb_build_object('success',true,'processed_rows',v_saved,'source_rows',v_count);
END
$function$;

REVOKE ALL ON FUNCTION public.save_cancelled_dispatch_invoices(jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_cancelled_dispatch_invoices(jsonb) TO authenticated;
