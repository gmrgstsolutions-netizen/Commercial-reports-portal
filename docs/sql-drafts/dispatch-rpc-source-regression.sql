-- READ-ONLY source regression checks for the corrected dispatch RPC proposal.
-- Run only with SELECT privileges. No DDL, DML, RPC execution, or grants.
-- Production project inspected: arimgpcocnbuumwfxkmp; audited through 2026-12-20.

-- 1. Current cement source: normalized invoice uniqueness and cancellation exposure.
SELECT count(*) AS rows,
       count(DISTINCT upper(btrim(invoice_no))) AS distinct_invoice_keys,
       count(*) FILTER (WHERE nullif(btrim(invoice_no),'') IS NULL) AS blank_invoice_rows,
       count(*) FILTER (WHERE EXISTS (
         SELECT 1 FROM private.cancelled_dispatch_invoices c
         WHERE upper(btrim(c.invoice_no))=upper(btrim(d.invoice_no))
       )) AS cancelled_rows,
       coalesce(sum(qty) FILTER (WHERE EXISTS (
         SELECT 1 FROM private.cancelled_dispatch_invoices c
         WHERE upper(btrim(c.invoice_no))=upper(btrim(d.invoice_no))
       )),0) AS cancelled_qty_mt
FROM private.cement_dispatch_details d
WHERE dispatch_date>=DATE '2026-04-01'
  AND dispatch_date<DATE '2026-12-21';

-- 2. Current clinker source: normalized invoice uniqueness and cancellation exposure.
SELECT count(*) AS rows,
       count(DISTINCT upper(btrim(invoice_no))) AS distinct_invoice_keys,
       count(*) FILTER (WHERE nullif(btrim(invoice_no),'') IS NULL) AS blank_invoice_rows,
       count(*) FILTER (WHERE EXISTS (
         SELECT 1 FROM private.cancelled_dispatch_invoices c
         WHERE upper(btrim(c.invoice_no))=upper(btrim(d.invoice_no))
       )) AS cancelled_rows,
       coalesce(sum(qty) FILTER (WHERE EXISTS (
         SELECT 1 FROM private.cancelled_dispatch_invoices c
         WHERE upper(btrim(c.invoice_no))=upper(btrim(d.invoice_no))
       )),0) AS cancelled_qty_mt
FROM private.clinker_dispatch_invoices d
WHERE dispatch_date>=DATE '2026-04-01'
  AND dispatch_date<DATE '2026-12-21';

-- 3. Cement current versus legacy by month after applying the same cancellation rule.
WITH current_source AS (
  SELECT date_trunc('month',d.dispatch_date)::date AS month_start,
         count(*) AS current_rows,sum(d.qty) AS current_qty
  FROM private.cement_dispatch_details d
  WHERE d.dispatch_date>=DATE '2026-04-01' AND d.dispatch_date<DATE '2026-12-21'
    AND upper(btrim(d.product_code)) NOT IN ('CLN','CLINKER')
    AND NOT EXISTS (SELECT 1 FROM private.cancelled_dispatch_invoices c
      WHERE upper(btrim(c.invoice_no))=upper(btrim(d.invoice_no)))
  GROUP BY 1
),
legacy_source AS (
  SELECT date_trunc('month',l.report_date)::date AS month_start,
         count(*) AS legacy_rows,sum(l.qty) AS legacy_qty
  FROM private.report_saved_lines l
  WHERE l.kind='invoiced' AND l.report_date>=DATE '2026-04-01'
    AND l.report_date<DATE '2026-12-21'
    AND upper(btrim(l.product_code)) NOT IN ('CLN','CLINKER')
    AND NOT EXISTS (SELECT 1 FROM private.cancelled_dispatch_invoices c
      WHERE upper(btrim(c.invoice_no))=upper(btrim(coalesce(l.source_ref,''))))
  GROUP BY 1
)
SELECT coalesce(c.month_start,l.month_start) AS month_start,
       coalesce(c.current_rows,0) AS current_rows,
       coalesce(l.legacy_rows,0) AS legacy_rows,
       coalesce(c.current_qty,0) AS current_qty_mt,
       coalesce(l.legacy_qty,0) AS legacy_qty_mt,
       coalesce(c.current_qty,0)-coalesce(l.legacy_qty,0) AS difference_mt
FROM current_source c FULL JOIN legacy_source l USING(month_start)
ORDER BY 1;

-- 4. Clinker current versus legacy by month after applying the same cancellation rule.
-- This is a reconciliation diagnostic, not an instruction to add the two sources.
WITH current_source AS (
  SELECT date_trunc('month',d.dispatch_date)::date AS month_start,
         count(*) AS current_rows,sum(d.qty) AS current_qty
  FROM private.clinker_dispatch_invoices d
  WHERE d.dispatch_date>=DATE '2026-04-01' AND d.dispatch_date<DATE '2026-12-21'
    AND NOT EXISTS (SELECT 1 FROM private.cancelled_dispatch_invoices c
      WHERE upper(btrim(c.invoice_no))=upper(btrim(d.invoice_no)))
  GROUP BY 1
),
legacy_source AS (
  SELECT date_trunc('month',l.report_date)::date AS month_start,
         count(*) AS legacy_rows,sum(l.qty) AS legacy_qty,
         count(*) FILTER (WHERE nullif(btrim(l.source_ref),'') IS NULL) AS blank_invoice_rows
  FROM private.report_saved_lines l
  WHERE l.kind='invoiced' AND l.report_date>=DATE '2026-04-01'
    AND l.report_date<DATE '2026-12-21'
    AND upper(btrim(l.product_code)) IN ('CLN','CLINKER')
    AND NOT EXISTS (SELECT 1 FROM private.cancelled_dispatch_invoices c
      WHERE upper(btrim(c.invoice_no))=upper(btrim(coalesce(l.source_ref,''))))
  GROUP BY 1
)
SELECT coalesce(c.month_start,l.month_start) AS month_start,
       coalesce(c.current_rows,0) AS current_rows,
       coalesce(l.legacy_rows,0) AS legacy_rows,
       coalesce(l.blank_invoice_rows,0) AS legacy_blank_invoice_rows,
       coalesce(c.current_qty,0) AS current_qty_mt,
       coalesce(l.legacy_qty,0) AS legacy_qty_mt,
       coalesce(c.current_qty,0)-coalesce(l.legacy_qty,0) AS difference_mt
FROM current_source c FULL JOIN legacy_source l USING(month_start)
ORDER BY 1;

-- 5. Current Under-Loading snapshot identity and status distribution.
WITH latest AS (
  SELECT max(uploaded_at) AS uploaded_at
  FROM private.dispatch_under_loading_current
)
SELECT d.uploaded_at,
       count(*) AS rows,
       count(DISTINCT d.packslip_key) AS packslip_keys,
       count(*) FILTER (WHERE upper(btrim(d.packslip_status))='ALLOCATED') AS allocated_rows,
       count(DISTINCT upper(btrim(d.item_code))) AS product_codes,
       sum(d.qty) AS total_qty_mt
FROM private.dispatch_under_loading_current d
WHERE d.uploaded_at=(SELECT uploaded_at FROM latest)
GROUP BY d.uploaded_at;

-- 6. Source contract smoke checks: expected product/item codes are visible.
SELECT 'cement' AS source, upper(btrim(product_code)) AS product_code,
       count(*) AS rows, sum(qty) AS qty_mt
FROM private.cement_dispatch_details
WHERE dispatch_date>=DATE '2026-04-01' AND dispatch_date<DATE '2026-12-21'
GROUP BY 1,2
UNION ALL
SELECT 'clinker',upper(btrim(product_code)),count(*),sum(qty)
FROM private.clinker_dispatch_invoices
WHERE dispatch_date>=DATE '2026-04-01' AND dispatch_date<DATE '2026-12-21'
GROUP BY 1,2
UNION ALL
SELECT 'under_loading',upper(btrim(item_code)),count(*),sum(qty)
FROM private.dispatch_under_loading_current
GROUP BY 1,2
ORDER BY 1,2;


-- 7. Cement legacy/current reconciliation keys. Expected on the audited period:
--    line_key and invoice matches must have identical date/product/quantity;
--    report unmatched legacy rows and current-only rows for review.
WITH current_rows AS (
  SELECT line_key,upper(btrim(invoice_no)) invoice_key,dispatch_date,
         upper(btrim(product_code)) product_code,qty
  FROM private.cement_dispatch_details
  WHERE dispatch_date>=DATE '2026-04-01' AND dispatch_date<DATE '2026-12-21'
),
legacy_rows AS (
  SELECT line_key,upper(btrim(coalesce(source_ref,''))) invoice_key,report_date,
         upper(btrim(product_code)) product_code,qty
  FROM private.report_saved_lines
  WHERE kind='invoiced' AND report_date>=DATE '2026-04-01'
    AND report_date<DATE '2026-12-21'
    AND upper(btrim(product_code)) NOT IN ('CLN','CLINKER')
),
legacy_match AS (
  SELECT l.*,
    CASE WHEN EXISTS (SELECT 1 FROM current_rows c
      WHERE c.dispatch_date=l.report_date AND nullif(l.line_key,'') IS NOT NULL AND c.line_key=l.line_key)
      THEN 'line_key'
      WHEN EXISTS (SELECT 1 FROM current_rows c
      WHERE c.dispatch_date=l.report_date AND l.invoice_key<>'' AND c.invoice_key=l.invoice_key)
      THEN 'invoice'
      ELSE 'unmatched' END AS match_type
  FROM legacy_rows l
)
SELECT match_type,count(*) AS legacy_rows
FROM legacy_match
GROUP BY match_type
ORDER BY match_type;

-- 8. Clinker legacy/current composite reconciliation. No invoice reference is
--    required because 6,040 historical/current legacy clinker rows have blank
--    source_ref values; the match uses date + exact quantity + normalized truck.
SELECT
  (SELECT count(*) FROM private.clinker_dispatch_invoices d
   WHERE d.dispatch_date>=DATE '2026-04-01' AND d.dispatch_date<DATE '2026-12-21'
     AND EXISTS (SELECT 1 FROM private.report_saved_lines l
       WHERE l.kind='invoiced' AND upper(btrim(l.product_code)) IN ('CLN','CLINKER')
         AND l.report_date=d.dispatch_date AND l.qty=d.qty
         AND regexp_replace(upper(coalesce(l.truck,'')),'[^A-Z0-9]','','g')
           =regexp_replace(upper(coalesce(d.vehicle_no,'')),'[^A-Z0-9]','','g')
     )
  ) AS current_rows_with_legacy_match,
  (SELECT count(*) FROM private.clinker_dispatch_invoices d
   WHERE d.dispatch_date>=DATE '2026-04-01' AND d.dispatch_date<DATE '2026-12-21'
     AND NOT EXISTS (SELECT 1 FROM private.report_saved_lines l
       WHERE l.kind='invoiced' AND upper(btrim(l.product_code)) IN ('CLN','CLINKER')
         AND l.report_date=d.dispatch_date AND l.qty=d.qty
         AND regexp_replace(upper(coalesce(l.truck,'')),'[^A-Z0-9]','','g')
           =regexp_replace(upper(coalesce(d.vehicle_no,'')),'[^A-Z0-9]','','g')
     )
  ) AS current_only_rows,
  (SELECT count(*) FROM private.report_saved_lines l
   WHERE l.kind='invoiced' AND upper(btrim(l.product_code)) IN ('CLN','CLINKER')
     AND l.report_date>=DATE '2026-04-01' AND l.report_date<DATE '2026-12-21'
     AND NOT EXISTS (SELECT 1 FROM private.clinker_dispatch_invoices d
       WHERE d.dispatch_date=l.report_date AND d.qty=l.qty
         AND regexp_replace(upper(coalesce(d.vehicle_no,'')),'[^A-Z0-9]','','g')
           =regexp_replace(upper(coalesce(l.truck,'')),'[^A-Z0-9]','','g')
     )
  ) AS legacy_only_rows;


-- 9. Triangulate CLN rows found in cement_dispatch_details against the
--    dedicated clinker source and the legacy clinker invoice source.
--    These rows are excluded from cement totals; do not add them as a third
--    clinker source unless this de-duplication check is redesigned.
WITH cement_cln AS (
  SELECT invoice_no,dispatch_date,qty
  FROM private.cement_dispatch_details
  WHERE upper(btrim(product_code)) IN ('CLN','CLINKER')
    AND dispatch_date>=DATE '2026-04-01' AND dispatch_date<DATE '2026-12-21'
)
SELECT
  count(*) AS cement_cln_rows,
  coalesce(sum(c.qty),0) AS cement_cln_qty_mt,
  count(*) FILTER(WHERE k.invoice_no IS NOT NULL) AS dedicated_clinker_invoice_matches,
  count(*) FILTER(WHERE k.invoice_no IS NOT NULL
    AND (k.dispatch_date<>c.dispatch_date OR k.qty<>c.qty)) AS dedicated_match_differences,
  count(*) FILTER(WHERE k.invoice_no IS NULL
    AND EXISTS (SELECT 1 FROM private.report_saved_lines l
      WHERE l.kind='invoiced' AND upper(btrim(l.product_code)) IN ('CLN','CLINKER')
        AND upper(btrim(coalesce(l.source_ref,'')))=upper(btrim(c.invoice_no))
        AND l.report_date=c.dispatch_date AND l.qty=c.qty
    )) AS legacy_invoice_date_qty_matches,
  count(*) FILTER(WHERE k.invoice_no IS NULL
    AND NOT EXISTS (SELECT 1 FROM private.report_saved_lines l
      WHERE l.kind='invoiced' AND upper(btrim(l.product_code)) IN ('CLN','CLINKER')
        AND upper(btrim(coalesce(l.source_ref,'')))=upper(btrim(c.invoice_no))
        AND l.report_date=c.dispatch_date AND l.qty=c.qty
    )) AS unresolved_cement_cln_rows
FROM cement_cln c
LEFT JOIN private.clinker_dispatch_invoices k
  ON upper(btrim(k.invoice_no))=upper(btrim(c.invoice_no));

-- 10. Verify the exact latest Under-Loading file snapshot, including blank
--     item-code rows, product count, packslip uniqueness and total quantity.
WITH latest AS (
  SELECT max(uploaded_at) AS uploaded_at
  FROM private.dispatch_under_loading_current
)
SELECT d.uploaded_at,
       count(*) AS rows,
       count(DISTINCT d.packslip_key) AS distinct_packslip_keys,
       count(*) FILTER(WHERE nullif(btrim(d.item_code),'') IS NULL) AS blank_item_code_rows,
       count(DISTINCT upper(btrim(d.item_code))) AS distinct_item_codes,
       coalesce(sum(d.qty),0) AS qty_mt
FROM private.dispatch_under_loading_current d
WHERE d.uploaded_at=(SELECT uploaded_at FROM latest)
GROUP BY d.uploaded_at;


-- 11. Current-source geography/transporter completeness used to validate the
--     day-wise fallback. This is a diagnostic only; it does not change rows.
SELECT 'clinker_current' AS source,
       count(*) AS rows,
       count(*) FILTER(WHERE nullif(btrim(transporter_code),'') IS NOT NULL) AS transporter_present,
       count(*) FILTER(WHERE nullif(btrim(state_name),'') IS NOT NULL) AS state_present,
       count(*) FILTER(WHERE nullif(btrim(district_name),'') IS NOT NULL) AS district_present,
       count(*) FILTER(WHERE nullif(btrim(customer_name),'') IS NOT NULL) AS customer_present
FROM private.clinker_dispatch_invoices
WHERE dispatch_date>=DATE '2026-04-01' AND dispatch_date<DATE '2026-12-21';

-- 12. Number of matched clinker current rows whose geography can be enriched
--     from the legacy row. The corrected day-wise RPC uses these fields only
--     when the current-source state/district is blank.
SELECT count(*) AS matched_rows,
       count(*) FILTER(WHERE nullif(btrim(d.state_name),'') IS NULL
         AND nullif(btrim(l.state_name),'') IS NOT NULL) AS state_fallback_rows,
       count(*) FILTER(WHERE nullif(btrim(d.district_name),'') IS NULL
         AND nullif(btrim(l.district_name),'') IS NOT NULL) AS district_fallback_rows
FROM private.clinker_dispatch_invoices d
JOIN private.report_saved_lines l
  ON l.kind='invoiced'
 AND upper(btrim(l.product_code)) IN ('CLN','CLINKER')
 AND l.report_date=d.dispatch_date AND l.qty=d.qty
 AND regexp_replace(upper(coalesce(l.truck,'')),'[^A-Z0-9]','','g')
   =regexp_replace(upper(coalesce(d.vehicle_no,'')),'[^A-Z0-9]','','g')
WHERE d.dispatch_date>=DATE '2026-04-01' AND d.dispatch_date<DATE '2026-12-21';
