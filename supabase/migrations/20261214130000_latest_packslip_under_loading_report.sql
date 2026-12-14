-- USE THE LATEST PACKSLIP DETAILS SNAPSHOT FOR THE UNDER-LOADING REPORT
-- When a Packslip Details snapshot exists, it becomes the current under-loading
-- source. Packslips already found in completed Cement/Clinker invoices are
-- excluded. If no Packslip Details snapshot exists yet, preserve the legacy
-- allocated-report behavior without changing historical report rows.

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

  -- Prefer the latest Packslip Details snapshot once the new uploader has
  -- supplied one. Keep only allocated/non-invoiced rows, and remove a
  -- Packslip as soon as it is present in completed Cement or Clinker source.
  IF EXISTS (SELECT 1 FROM private.dispatch_under_loading_current) THEN
    WITH latest_allocations AS (
      SELECT
        COALESCE(NULLIF(upper(btrim(p.state_name)), ''), 'STATE NOT AVAILABLE') AS state_name,
        COALESCE(NULLIF(upper(btrim(p.district_name)), ''), 'DISTRICT NOT AVAILABLE') AS district_name,
        COALESCE(NULLIF(btrim(p.order_no), ''), 'ORDER NOT AVAILABLE') AS order_no,
        COALESCE(NULLIF(upper(btrim(p.customer_name)), ''), 'CUSTOMER NOT AVAILABLE') AS customer_name,
        COALESCE(NULLIF(upper(btrim(p.truck_no)), ''), 'TRUCK NOT AVAILABLE') AS truck_no,
        upper(btrim(p.item_code)) AS product_code,
        p.qty
      FROM private.dispatch_under_loading_current p
      WHERE upper(btrim(COALESCE(p.packslip_status,''))) NOT IN ('INVOICED','CANCELLED')
        AND NOT EXISTS (
          SELECT 1
          FROM private.cement_dispatch_details c
          WHERE upper(regexp_replace(btrim(replace(COALESCE(c.packslip_no,''),chr(160),' ')), '[[:space:]]+', '', 'g')) = p.packslip_key
        )
        AND NOT EXISTS (
          SELECT 1
          FROM private.clinker_dispatch_source_rows cr
          WHERE upper(regexp_replace(btrim(replace(COALESCE(cr.source_payload->>'Packslipno',cr.source_payload->>'Packslip No',cr.source_payload->>'Pack Slip No',''),chr(160),' ')), '[[:space:]]+', '', 'g')) = p.packslip_key
        )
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
  END IF;

  -- Backward-compatible fallback until a Packslip Details file is uploaded.
  -- Under Loading remains a current snapshot, not a historical cumulative ledger.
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

REVOKE ALL ON FUNCTION public.get_under_loading_report(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_under_loading_report(date) TO authenticated;

COMMENT ON FUNCTION public.get_under_loading_report(date) IS
  'Latest Packslip Details under-loading snapshot, excluding packslips already found in completed Cement/Clinker invoices; falls back to legacy latest allocated report until first Packslip Details upload.';
