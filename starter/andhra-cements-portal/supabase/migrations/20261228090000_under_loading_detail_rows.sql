-- Preserve the existing access checks and latest-allocation snapshot semantics.
-- Return the original allocation detail lines so the report can display
-- transporter code and product code without aggregating away those fields.
CREATE OR REPLACE FUNCTION public.get_under_loading_report(p_date date)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
DECLARE
  result jsonb;
BEGIN
  PERFORM private.assert_viewer_report_permission('under_loading');

  IF p_date IS NULL THEN
    RAISE EXCEPTION 'Select a report date';
  END IF;

  PERFORM private.assert_viewer_date_access(p_date);

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (SELECT auth.uid())
      AND is_active
      AND role IN ('viewer', 'admin', 'uploader')
  ) THEN
    RAISE EXCEPTION 'Viewer or administrator access required';
  END IF;

  -- Under Loading is a current snapshot, not a historical cumulative ledger.
  WITH latest_file AS (
    SELECT max(report_date) AS report_date
    FROM private.report_saved_lines
    WHERE kind = 'allocated'
  ),
  latest_allocations AS (
    SELECT
      COALESCE(NULLIF(upper(btrim(state_name)), ''), 'STATE NOT AVAILABLE') AS state_name,
      COALESCE(NULLIF(upper(btrim(district_name)), ''), 'DISTRICT NOT AVAILABLE') AS district_name,
      COALESCE(NULLIF(btrim(order_no), ''), NULLIF(btrim(source_ref), ''), 'ORDER NOT AVAILABLE') AS order_no,
      COALESCE(NULLIF(upper(btrim(customer_name)), ''), 'CUSTOMER NOT AVAILABLE') AS customer_name,
      COALESCE(NULLIF(upper(btrim(truck)), ''), NULLIF(btrim(source_ref), ''), 'TRUCK NOT AVAILABLE') AS truck_no,
      COALESCE(NULLIF(upper(btrim(carrier_code)), ''), 'TRANSPORTER NOT AVAILABLE') AS carrier_code,
      upper(btrim(product_code)) AS product_code,
      qty
    FROM private.report_saved_lines a
    WHERE kind = 'allocated'
      AND report_date = (SELECT report_date FROM latest_file)
      AND NOT EXISTS (
        SELECT 1
        FROM private.cement_dispatch_details d
        WHERE regexp_replace(upper(btrim(coalesce(d.packslip_no, ''))), '[^A-Z0-9]', '', 'g')
          = regexp_replace(upper(btrim(coalesce(a.source_ref, ''))), '[^A-Z0-9]', '', 'g')
          AND btrim(coalesce(a.source_ref, '')) <> ''
      )
  )
  SELECT jsonb_build_object(
    'report_date', p_date,
    'rows', COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'state_name', state_name,
          'district_name', district_name,
          'order_no', order_no,
          'customer_name', customer_name,
          'truck_no', truck_no,
          'carrier_code', carrier_code,
          'product_code', product_code,
          'qty', qty
        )
        ORDER BY
          CASE WHEN product_code IN ('CLN', 'CLINKER') THEN 1 ELSE 0 END,
          state_name,
          district_name,
          order_no,
          customer_name,
          truck_no,
          product_code,
          carrier_code
      ),
      '[]'::jsonb
    )
  )
  INTO result
  FROM latest_allocations;

  RETURN result;
END
$function$;
