-- CANDIDATE MIGRATION ONLY — DO NOT APPLY TO PRODUCTION WITHOUT SEPARATE EXPLICIT APPROVAL.
-- Replaces the legacy-only Clinker customer report source with a hybrid read:
-- dedicated current clinker invoices plus unmatched legacy-only rows.
-- Function signature, SQL/STABLE attributes, search_path and existing ACLs are preserved.
-- This migration intentionally contains no GRANT/REVOKE or table/data changes.
--
-- Required before Production approval:
-- 1. Run isolated PostgreSQL fixture tests for duplicate keys, cancellations,
--    legacy-only retention, exact/split vehicle matching and FY/month/date bounds.
-- 2. Compare the complete JSON response with the public wrapper contract.
-- 3. Verify authenticated viewer/admin access and existing function owner/ACLs.
-- 4. Confirm source counts against the intended report period.
--
CREATE OR REPLACE FUNCTION private.clinker_customer_report_data(p_date date)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
WITH bounds AS (
  SELECT p_date AS report_date,
    date_trunc('month',p_date)::date AS month_start,
    make_date(extract(year FROM p_date)::integer -
      CASE WHEN extract(month FROM p_date)<4 THEN 1 ELSE 0 END,4,1) AS fy_start
),
lines AS (
  -- Current dedicated clinker invoice source for FY 2026-27 onward.
  SELECT d.dispatch_date AS sale_date,d.qty,
    coalesce(nullif(btrim(d.customer_name),''),'Customer unspecified') AS customer_name
  FROM private.clinker_dispatch_invoices d
  CROSS JOIN bounds b
  WHERE p_date>=DATE '2026-04-01'
    AND d.dispatch_date BETWEEN b.fy_start AND b.report_date
    AND NOT EXISTS (SELECT 1 FROM private.cancelled_dispatch_invoices c
      WHERE upper(btrim(c.invoice_no))=upper(btrim(d.invoice_no)))

  UNION ALL

  -- Retain the existing historical customer resolution for dates before
  -- the dedicated current clinker source began.
  SELECT s.report_date,s.qty,
    coalesce(nullif(btrim(s.customer_name),''),exact_match.customer_name,
      split_match.customer_name,'Customer unspecified')
  FROM private.report_saved_lines s
  CROSS JOIN bounds b
  -- Resolve against the dedicated source with scalar lateral aggregates.
  -- A direct row join here can multiply a legacy row when several current
  -- invoices share the same vehicle/date/quantity key.
  LEFT JOIN LATERAL (
    SELECT CASE WHEN count(DISTINCT upper(btrim(x.customer_name)))=1
      THEN min(btrim(x.customer_name)) ELSE NULL END AS customer_name
    FROM private.clinker_dispatch_invoices x
    WHERE x.dispatch_date=s.report_date AND x.qty=s.qty
      AND regexp_replace(upper(coalesce(x.vehicle_no,'')),'[^A-Z0-9]','','g')
        =regexp_replace(upper(coalesce(s.truck,'')),'[^A-Z0-9]','','g')
      AND nullif(btrim(x.customer_name),'') IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM private.cancelled_dispatch_invoices cx
        WHERE upper(btrim(cx.invoice_no))=upper(btrim(x.invoice_no)))
  ) exact_match ON true
  LEFT JOIN LATERAL (
    SELECT CASE WHEN count(*)=1 THEN min(customer_name) ELSE NULL END AS customer_name
    FROM (
      SELECT min(btrim(x.customer_name)) AS customer_name
      FROM private.clinker_dispatch_invoices x
      WHERE x.dispatch_date=s.report_date
        AND regexp_replace(upper(coalesce(x.vehicle_no,'')),'[^A-Z0-9]','','g')
          =regexp_replace(upper(coalesce(s.truck,'')),'[^A-Z0-9]','','g')
        AND nullif(btrim(x.customer_name),'') IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM private.cancelled_dispatch_invoices cx
          WHERE upper(btrim(cx.invoice_no))=upper(btrim(x.invoice_no)))
      GROUP BY upper(btrim(x.customer_name))
      HAVING abs(sum(x.qty)-s.qty)<0.01
    ) matched_customers
  ) split_match ON true
  WHERE s.kind='invoiced'
    AND upper(btrim(s.product_code)) IN ('CLN','CLINKER')
    AND s.report_date BETWEEN b.fy_start AND b.report_date
    AND (
      p_date<DATE '2026-04-01'
      OR (
        NOT EXISTS (
          SELECT 1 FROM private.clinker_dispatch_invoices invoice_match
          WHERE upper(btrim(invoice_match.invoice_no))=
            upper(btrim(coalesce(s.source_ref,'')))
        )
        AND NOT EXISTS (
          SELECT 1 FROM private.clinker_dispatch_invoices current_row
          WHERE current_row.dispatch_date=s.report_date AND current_row.qty=s.qty
            AND nullif(regexp_replace(upper(coalesce(current_row.vehicle_no,'')),'[^A-Z0-9]','','g'),'') IS NOT NULL
            AND regexp_replace(upper(coalesce(current_row.vehicle_no,'')),'[^A-Z0-9]','','g')
              =regexp_replace(upper(coalesce(s.truck,'')),'[^A-Z0-9]','','g')
            AND NOT EXISTS (SELECT 1 FROM private.cancelled_dispatch_invoices cc
              WHERE upper(btrim(cc.invoice_no))=upper(btrim(current_row.invoice_no)))
        )
        AND NOT EXISTS (
          SELECT 1
          FROM private.clinker_dispatch_invoices split_rows
          WHERE split_rows.dispatch_date=s.report_date
            AND nullif(regexp_replace(upper(coalesce(split_rows.vehicle_no,'')),'[^A-Z0-9]','','g'),'') IS NOT NULL
            AND regexp_replace(upper(coalesce(split_rows.vehicle_no,'')),'[^A-Z0-9]','','g')
              =regexp_replace(upper(coalesce(s.truck,'')),'[^A-Z0-9]','','g')
            AND NOT EXISTS (SELECT 1 FROM private.cancelled_dispatch_invoices cs
              WHERE upper(btrim(cs.invoice_no))=upper(btrim(split_rows.invoice_no)))
          GROUP BY split_rows.dispatch_date,
            regexp_replace(upper(coalesce(split_rows.vehicle_no,'')),'[^A-Z0-9]','','g')
          HAVING abs(sum(split_rows.qty)-s.qty)<0.01
        )
      )
    )
    AND NOT EXISTS (SELECT 1 FROM private.cancelled_dispatch_invoices c
      WHERE upper(btrim(c.invoice_no))=upper(btrim(coalesce(s.source_ref,''))))
),
grouped AS (
  SELECT min(l.customer_name) AS customer_name,
    coalesce(sum(l.qty) FILTER (WHERE l.sale_date=b.report_date),0) on_date_qty,
    coalesce(sum(l.qty) FILTER (WHERE l.sale_date>=b.month_start),0) mtd_qty,
    coalesce(sum(l.qty),0) ytd_qty
  FROM lines l CROSS JOIN bounds b
  GROUP BY upper(btrim(l.customer_name))
)
SELECT jsonb_build_object(
  'report_date',p_date,'fy_start',(SELECT fy_start FROM bounds),'uom','MT',
  'rows',coalesce((SELECT jsonb_agg(to_jsonb(g) ORDER BY customer_name) FROM grouped g),'[]'::jsonb),
  'totals',jsonb_build_object(
    'on_date_qty',coalesce((SELECT sum(on_date_qty) FROM grouped),0),
    'mtd_qty',coalesce((SELECT sum(mtd_qty) FROM grouped),0),
    'ytd_qty',coalesce((SELECT sum(ytd_qty) FROM grouped),0)
  )
)
$function$;
