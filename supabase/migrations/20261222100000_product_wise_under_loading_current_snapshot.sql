-- Production migration: current Under-Loading snapshot for Product-wise Dispatch.
-- Read-only RPC. Does not mutate report data or replace existing report functions.

CREATE OR REPLACE FUNCTION public.get_product_wise_under_loading_summary(p_date date)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
DECLARE
  v_snapshot_date date;
  v_uploaded_at timestamptz;
  v_products jsonb;
BEGIN
  IF p_date IS NULL THEN
    RAISE EXCEPTION 'Select a report date';
  END IF;

  -- This endpoint supplies the Product-wise Dispatch report only.
  PERFORM private.assert_viewer_report_permission('product');
  PERFORM private.assert_viewer_date_access(p_date);

  SELECT s.packslip_date, s.uploaded_at
    INTO v_snapshot_date, v_uploaded_at
  FROM private.dispatch_under_loading_current AS s
  ORDER BY s.packslip_date DESC, s.uploaded_at DESC
  LIMIT 1;

  SELECT coalesce(
    jsonb_agg(to_jsonb(x) ORDER BY x.product_code),
    '[]'::jsonb
  )
  INTO v_products
  FROM (
    SELECT
      upper(btrim(s.item_code)) AS product_code,
      coalesce(sum(s.qty), 0) AS under_loading_qty,
      count(DISTINCT nullif(upper(btrim(s.truck_no)), ''))::integer AS loading_truck_count,
      coalesce(
        string_agg(
          DISTINCT upper(btrim(s.carrier_code)),
          ', ' ORDER BY upper(btrim(s.carrier_code))
        ) FILTER (WHERE nullif(btrim(s.carrier_code), '') IS NOT NULL),
        ''
      ) AS carrier_codes
    FROM private.dispatch_under_loading_current AS s
    WHERE s.packslip_date = v_snapshot_date
      AND nullif(btrim(s.item_code), '') IS NOT NULL
    GROUP BY upper(btrim(s.item_code))
  ) AS x;

  RETURN jsonb_build_object(
    'report_date', p_date,
    'snapshot_date', v_snapshot_date,
    'snapshot_uploaded_at', v_uploaded_at,
    'products', CASE
      WHEN p_date = v_snapshot_date THEN coalesce(v_products, '[]'::jsonb)
      ELSE '[]'::jsonb
    END
  );
END
$function$;

-- Match the existing authenticated-only report RPC ACL convention.
REVOKE ALL ON FUNCTION public.get_product_wise_under_loading_summary(date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_product_wise_under_loading_summary(date) TO authenticated, service_role;
