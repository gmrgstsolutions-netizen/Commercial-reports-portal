-- PRODUCTION DISPATCH READ-PATH REGRESSION QUERIES
-- Read-only audit script. Run against Production only with SELECT privileges.
-- This file performs no INSERT, UPDATE, DELETE, DDL, RPC replacement, GRANT, or policy change.
-- Period audited in the companion report: FY 2026-27 through 20-Dec-2026.

-- 1) Cement current source versus legacy invoiced lines, after the same normalized
--    cancellation exclusion. This is an aggregate diagnostic, not an approval to cut over.
WITH current_source AS (
  SELECT upper(btrim(d.product_code)) AS product_code,
         count(*) AS row_count,
         count(DISTINCT upper(btrim(d.invoice_no))) AS invoice_count,
         sum(d.qty) AS qty
  FROM private.cement_dispatch_details d
  WHERE d.dispatch_date >= DATE '2026-04-01'
    AND d.dispatch_date < DATE '2026-12-21'
    AND NOT EXISTS (
      SELECT 1
      FROM private.cancelled_dispatch_invoices c
      WHERE upper(btrim(c.invoice_no)) = upper(btrim(d.invoice_no))
    )
  GROUP BY 1
),
legacy_source AS (
  SELECT upper(btrim(l.product_code)) AS product_code,
         count(*) AS row_count,
         count(DISTINCT upper(btrim(l.source_ref))) AS invoice_count,
         sum(l.qty) AS qty
  FROM private.report_saved_lines l
  WHERE l.kind = 'invoiced'
    AND l.report_date >= DATE '2026-04-01'
    AND l.report_date < DATE '2026-12-21'
    AND upper(btrim(l.product_code)) NOT IN ('CLN', 'CLINKER')
    AND NOT EXISTS (
      SELECT 1
      FROM private.cancelled_dispatch_invoices c
      WHERE upper(btrim(c.invoice_no)) = upper(btrim(coalesce(l.source_ref, '')))
    )
  GROUP BY 1
)
SELECT coalesce(c.product_code, l.product_code) AS product_code,
       coalesce(c.row_count, 0) AS current_rows,
       coalesce(l.row_count, 0) AS legacy_rows,
       coalesce(c.invoice_count, 0) AS current_invoices,
       coalesce(l.invoice_count, 0) AS legacy_invoices,
       coalesce(c.qty, 0) AS current_qty_mt,
       coalesce(l.qty, 0) AS legacy_qty_mt,
       coalesce(c.qty, 0) - coalesce(l.qty, 0) AS qty_difference_mt
FROM current_source c
FULL JOIN legacy_source l USING (product_code)
ORDER BY 1;

-- 2) Cement current-source cancellation exposure. This should remain excluded
--    consistently from every invoiced cement report.
SELECT count(*) AS current_cement_rows,
       count(*) FILTER (
         WHERE EXISTS (
           SELECT 1 FROM private.cancelled_dispatch_invoices c
           WHERE upper(btrim(c.invoice_no)) = upper(btrim(d.invoice_no))
         )
       ) AS cancelled_rows,
       coalesce(sum(d.qty) FILTER (
         WHERE EXISTS (
           SELECT 1 FROM private.cancelled_dispatch_invoices c
           WHERE upper(btrim(c.invoice_no)) = upper(btrim(d.invoice_no))
         )
       ), 0) AS cancelled_qty_mt
FROM private.cement_dispatch_details d
WHERE d.dispatch_date >= DATE '2026-04-01'
  AND d.dispatch_date < DATE '2026-12-21';

-- 3) Invoice uniqueness checks for the current authoritative sources.
SELECT 'cement_dispatch_details' AS source,
       count(*) AS rows,
       count(*) FILTER (WHERE nullif(btrim(invoice_no), '') IS NULL) AS blank_invoice_rows,
       count(*) - count(DISTINCT upper(btrim(invoice_no))) AS duplicate_invoice_excess
FROM private.cement_dispatch_details
WHERE dispatch_date >= DATE '2026-04-01'
  AND dispatch_date < DATE '2026-12-21'
UNION ALL
SELECT 'clinker_dispatch_invoices',
       count(*),
       count(*) FILTER (WHERE nullif(btrim(invoice_no), '') IS NULL),
       count(*) - count(DISTINCT upper(btrim(invoice_no)))
FROM private.clinker_dispatch_invoices
WHERE dispatch_date >= DATE '2026-04-01'
  AND dispatch_date < DATE '2026-12-21';

-- 4) Clinker current source versus legacy history. Do not add these sources;
--    reconcile invoice identities and retain pre-cutover history separately.
WITH current_source AS (
  SELECT count(*) AS rows, count(DISTINCT upper(btrim(invoice_no))) AS invoices,
         coalesce(sum(qty), 0) AS qty
  FROM private.clinker_dispatch_invoices
  WHERE dispatch_date >= DATE '2026-04-01'
    AND dispatch_date < DATE '2026-12-21'
),
legacy_source AS (
  SELECT count(*) AS rows, count(DISTINCT upper(btrim(source_ref))) AS invoices,
         coalesce(sum(qty), 0) AS qty
  FROM private.report_saved_lines
  WHERE kind = 'invoiced'
    AND upper(btrim(product_code)) IN ('CLN', 'CLINKER')
    AND report_date >= DATE '2026-04-01'
    AND report_date < DATE '2026-12-21'
    AND NOT EXISTS (
      SELECT 1 FROM private.cancelled_dispatch_invoices c
      WHERE upper(btrim(c.invoice_no)) = upper(btrim(coalesce(source_ref, '')))
    )
)
SELECT 'current_clinker_dispatch_invoices' AS source, * FROM current_source
UNION ALL
SELECT 'legacy_clinker_report_saved_lines', * FROM legacy_source;

-- 5) Under-Loading snapshot counts and basic legacy-key coverage.
--    Key coverage is only a triage metric; it is not a final packslip reconciliation.
WITH latest_legacy AS (
  SELECT *
  FROM private.report_saved_lines
  WHERE kind = 'allocated'
    AND report_date = (
      SELECT max(report_date)
      FROM private.report_saved_lines
      WHERE kind = 'allocated'
    )
)
SELECT (SELECT count(*) FROM private.dispatch_under_loading_current) AS current_snapshot_rows,
       (SELECT count(DISTINCT packslip_key) FROM private.dispatch_under_loading_current) AS current_packslip_keys,
       (SELECT coalesce(sum(qty), 0) FROM private.dispatch_under_loading_current
        WHERE upper(coalesce(packslip_status, '')) = 'ALLOCATED') AS current_allocated_qty_mt,
       (SELECT count(*) FROM latest_legacy) AS latest_legacy_allocated_rows,
       (SELECT coalesce(sum(qty), 0) FROM latest_legacy) AS latest_legacy_allocated_qty_mt,
       (SELECT count(*) FROM latest_legacy l
        WHERE EXISTS (
          SELECT 1 FROM private.dispatch_under_loading_current c
          WHERE c.packslip_key = l.source_ref OR c.packslip_key = l.order_no
        )) AS legacy_rows_with_tested_key_match;
