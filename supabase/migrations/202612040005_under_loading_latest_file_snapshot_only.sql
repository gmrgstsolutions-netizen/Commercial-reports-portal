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
  IF p_date IS NULL THEN
    RAISE EXCEPTION 'Select a report date';
  END IF;

  PERFORM private.assert_viewer_date_access(p_date);

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (SELECT auth.uid())
      AND is_active
      AND role IN ('viewer', 'admin')
  ) THEN
    RAISE EXCEPTION 'Viewer or administrator access required';
  END IF;

  -- Under Loading is a current snapshot, not a historical cumulative ledger.
  -- The newest report_date in allocated lines represents the latest uploaded
  -- Under Loading file. All older allocated snapshots are treated as loaded/
  -- invoiced and are deliberately excluded.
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
      upper(btrim(product_code)) AS product_code,
      qty
    FROM private.report_saved_lines
    WHERE kind = 'allocated'
      AND report_date = (SELECT report_date FROM latest_file)
  )
  SELECT jsonb_build_object(
    'report_date', p_date,
    'rows', COALESCE(
      jsonb_agg(to_jsonb(x) ORDER BY x.state_name, x.district_name, x.order_no, x.customer_name, x.truck_no),
      '[]'::jsonb
    )
  )
  INTO result
  FROM (
    SELECT
      state_name,
      district_name,
      order_no,
      customer_name,
      truck_no,
      COALESCE(sum(qty) FILTER (WHERE product_code IN ('CLN', 'CLINKER')), 0) AS clinker,
      COALESCE(sum(qty) FILTER (WHERE product_code = 'OPC53B'), 0) AS opc53b,
      COALESCE(sum(qty) FILTER (WHERE product_code = 'OPC53H'), 0) AS opc53h,
      COALESCE(sum(qty) FILTER (WHERE product_code = 'PPCB'), 0) AS ppcb,
      COALESCE(sum(qty) FILTER (WHERE product_code = 'PPCH'), 0) AS ppch,
      COALESCE(sum(qty), 0) AS total
    FROM latest_allocations
    GROUP BY state_name, district_name, order_no, customer_name, truck_no
  ) x;

  RETURN result;
END
$function$;