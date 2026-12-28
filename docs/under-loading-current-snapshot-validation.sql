-- Read-only validation for the Under Loading current-snapshot report.
-- Run in the Supabase SQL editor. This script does not modify data.
-- The grouped result must match get_product_wise_under_loading_summary(p_date)
-- by product quantity and distinct truck count for the same snapshot date.

WITH latest_snapshot AS (
  SELECT packslip_date, uploaded_at
  FROM private.dispatch_under_loading_current
  ORDER BY packslip_date DESC, uploaded_at DESC
  LIMIT 1
)
SELECT
  s.packslip_date AS snapshot_date,
  s.uploaded_at AS snapshot_uploaded_at,
  upper(btrim(s.item_code)) AS product_code,
  count(*) AS source_rows,
  count(DISTINCT NULLIF(upper(btrim(s.truck_no)), '')) AS distinct_trucks,
  sum(s.qty) AS quantity_mt
FROM private.dispatch_under_loading_current AS s
JOIN latest_snapshot AS latest
  ON latest.packslip_date = s.packslip_date
 AND latest.uploaded_at = s.uploaded_at
WHERE NULLIF(btrim(s.item_code), '') IS NOT NULL
GROUP BY s.packslip_date, s.uploaded_at, upper(btrim(s.item_code))
ORDER BY
  CASE WHEN upper(btrim(s.item_code)) IN ('CLN', 'CLINKER') THEN 1 ELSE 0 END,
  upper(btrim(s.item_code));

-- Overall source totals for the same latest snapshot.
WITH latest_snapshot AS (
  SELECT packslip_date, uploaded_at
  FROM private.dispatch_under_loading_current
  ORDER BY packslip_date DESC, uploaded_at DESC
  LIMIT 1
)
SELECT
  s.packslip_date AS snapshot_date,
  s.uploaded_at AS snapshot_uploaded_at,
  count(*) AS source_rows,
  count(DISTINCT NULLIF(upper(btrim(s.truck_no)), '')) AS distinct_trucks,
  sum(s.qty) AS quantity_mt
FROM private.dispatch_under_loading_current AS s
JOIN latest_snapshot AS latest
  ON latest.packslip_date = s.packslip_date
 AND latest.uploaded_at = s.uploaded_at
WHERE NULLIF(btrim(s.item_code), '') IS NOT NULL
GROUP BY s.packslip_date, s.uploaded_at;
