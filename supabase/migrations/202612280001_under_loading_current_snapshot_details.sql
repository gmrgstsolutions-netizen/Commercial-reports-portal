-- Make Under Loading Details read the same latest uploaded snapshot as
-- get_product_wise_under_loading_summary(date).
-- This is a current-snapshot report, not a historical ledger.
-- No source rows are modified by this function.

CREATE OR REPLACE FUNCTION public.get_under_loading_report(p_date date)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
DECLARE
  result jsonb;
  v_snapshot_date date;
  v_uploaded_at timestamptz;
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

  -- Keep snapshot selection identical to the product-wise summary RPC.
  SELECT s.packslip_date, s.uploaded_at
    INTO v_snapshot_date, v_uploaded_at
  FROM private.dispatch_under_loading_current AS s
  ORDER BY s.packslip_date DESC, s.uploaded_at DESC
  LIMIT 1;

  SELECT jsonb_build_object(
    'report_date', p_date,
    'snapshot_date', v_snapshot_date,
    'snapshot_uploaded_at', v_uploaded_at,
    'rows', CASE
      WHEN p_date = v_snapshot_date THEN COALESCE(
        (
          SELECT jsonb_agg(
            jsonb_build_object(
              'state_name', COALESCE(NULLIF(upper(btrim(s.state_name)), ''), 'STATE NOT AVAILABLE'),
              'district_name', COALESCE(NULLIF(upper(btrim(s.district_name)), ''), 'DISTRICT NOT AVAILABLE'),
              'order_no', COALESCE(NULLIF(btrim(s.order_no), ''), NULLIF(btrim(s.packslip_no), ''), 'ORDER NOT AVAILABLE'),
              'customer_name', COALESCE(NULLIF(upper(btrim(s.customer_name)), ''), 'CUSTOMER NOT AVAILABLE'),
              'truck_no', NULLIF(upper(btrim(s.truck_no)), ''),
              'carrier_code', COALESCE(NULLIF(upper(btrim(s.carrier_code)), ''), 'TRANSPORTER NOT AVAILABLE'),
              'product_code', upper(btrim(s.item_code)),
              'qty', s.qty
            )
            ORDER BY
              CASE WHEN upper(btrim(s.item_code)) IN ('CLN', 'CLINKER') THEN 1 ELSE 0 END,
              upper(btrim(s.state_name)),
              upper(btrim(s.district_name)),
              btrim(s.order_no),
              upper(btrim(s.customer_name)),
              upper(btrim(s.truck_no)),
              upper(btrim(s.item_code))
          )
          FROM private.dispatch_under_loading_current AS s
          WHERE s.packslip_date = v_snapshot_date
            AND NULLIF(btrim(s.item_code), '') IS NOT NULL
        ),
        '[]'::jsonb
      )
      ELSE '[]'::jsonb
    END
  )
  INTO result;

  RETURN result;
END
$function$;
