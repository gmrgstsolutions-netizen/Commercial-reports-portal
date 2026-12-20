-- DRAFT ONLY — DO NOT EXECUTE AGAINST PRODUCTION WITHOUT SEPARATE APPROVAL.
-- Product-wise Dispatch: use the Import Helper's latest current Under-Loading
-- snapshot for the matching business date, rather than report_summaries joined
-- to an older generic report_uploads row.
--
-- Read-only Production evidence (20-Dec-2026):
--   private.dispatch_under_loading_current: 43 rows / 1,111.00 MT
--   latest report_saved_lines kind='allocated': 36 rows / 1,128.00 MT
--   Current item codes include PPCSUPERL; the old Product-wise rendering
--   consumes only the report_summaries rows and therefore misses this source.
--
-- This is a NEW RPC. It does not replace get_state_district_report or
-- get_under_loading_report and does not mutate any table. The client should
-- use this snapshot only when snapshot_date = the Product-wise report date;
-- otherwise retain the historical report_summaries fallback.
--
-- Before approval: verify function ACL conventions and test with authenticated
-- viewer/admin accounts, including no-snapshot and historical-date cases.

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

  PERFORM private.assert_viewer_date_access(p_date);

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (SELECT auth.uid())
      AND is_active
      AND role IN ('viewer','admin')
  ) THEN
    RAISE EXCEPTION 'Viewer or administrator access required';
  END IF;

  SELECT max(packslip_date), max(uploaded_at)
    INTO v_snapshot_date, v_uploaded_at
  FROM private.dispatch_under_loading_current;

  SELECT coalesce(
    jsonb_agg(to_jsonb(x) ORDER BY x.product_code),
    '[]'::jsonb
  )
  INTO v_products
  FROM (
    SELECT
      upper(btrim(item_code)) AS product_code,
      coalesce(sum(qty),0) AS under_loading_qty,
      count(DISTINCT nullif(upper(btrim(truck_no)),''))::integer AS loading_truck_count,
      coalesce(
        string_agg(
          DISTINCT upper(btrim(carrier_code)),
          ', ' ORDER BY upper(btrim(carrier_code))
        ) FILTER (WHERE nullif(btrim(carrier_code),'') IS NOT NULL),
        ''
      ) AS carrier_codes
    FROM private.dispatch_under_loading_current
    WHERE p_date = v_snapshot_date
      AND nullif(btrim(item_code),'') IS NOT NULL
    GROUP BY upper(btrim(item_code))
  ) x;

  RETURN jsonb_build_object(
    'report_date',p_date,
    'snapshot_date',v_snapshot_date,
    'snapshot_uploaded_at',v_uploaded_at,
    'products',CASE WHEN p_date = v_snapshot_date THEN v_products ELSE '[]'::jsonb END
  );
END
$function$;

-- END DRAFT. No Production application has been authorized.
