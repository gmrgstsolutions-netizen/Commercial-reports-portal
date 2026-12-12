-- Clinker customer report date correction.
-- InvoiceDate is the business/reporting date; dispatch_date retains Shippeddate.
-- For invoice-linked report lines, OD / MTD / YTD use the canonical invoice_date.
-- Legacy lines without a resolvable invoice retain their saved report_date fallback.
-- This migration is source-control only until explicitly approved for staging.

CREATE INDEX IF NOT EXISTS clinker_dispatch_invoice_vehicle_invoice_date_idx
ON private.clinker_dispatch_invoices (
  regexp_replace(upper(COALESCE(vehicle_no, '')), '[^A-Z0-9]', '', 'g'),
  invoice_date
);

CREATE OR REPLACE FUNCTION private.clinker_customer_report_data(p_date date)
RETURNS jsonb
LANGUAGE sql
STABLE
SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
WITH bounds AS (
  SELECT
    p_date AS report_date,
    date_trunc('month', p_date)::date AS month_start,
    make_date(
      extract(year FROM p_date)::integer
        - CASE WHEN extract(month FROM p_date) < 4 THEN 1 ELSE 0 END,
      4,
      1
    ) AS fy_start
),
lines AS (
  SELECT
    COALESCE(d.invoice_date, s.report_date) AS sale_date,
    s.qty,
    COALESCE(
      NULLIF(btrim(s.customer_name), ''),
      NULLIF(btrim(d.customer_name), ''),
      exact_match.customer_name,
      split_match.customer_name,
      'Customer unspecified'
    ) AS customer_name
  FROM private.report_saved_lines s
  CROSS JOIN bounds b
  LEFT JOIN private.clinker_dispatch_invoices d
    ON upper(btrim(d.invoice_no)) = upper(btrim(NULLIF(s.source_ref, '')))
  LEFT JOIN LATERAL (
    SELECT
      CASE
        WHEN count(DISTINCT upper(btrim(x.customer_name))) = 1
        THEN min(btrim(x.customer_name))
        ELSE NULL
      END AS customer_name
    FROM private.clinker_dispatch_invoices x
    WHERE x.invoice_date = s.report_date
      AND x.qty = s.qty
      AND regexp_replace(upper(COALESCE(x.vehicle_no, '')), '[^A-Z0-9]', '', 'g')
        = regexp_replace(upper(COALESCE(s.truck, '')), '[^A-Z0-9]', '', 'g')
      AND NULLIF(btrim(x.customer_name), '') IS NOT NULL
  ) exact_match ON true
  LEFT JOIN LATERAL (
    SELECT
      CASE WHEN count(*) = 1 THEN min(customer_name) ELSE NULL END AS customer_name
    FROM (
      SELECT min(btrim(x.customer_name)) AS customer_name
      FROM private.clinker_dispatch_invoices x
      WHERE x.invoice_date = s.report_date
        AND regexp_replace(upper(COALESCE(x.vehicle_no, '')), '[^A-Z0-9]', '', 'g')
          = regexp_replace(upper(COALESCE(s.truck, '')), '[^A-Z0-9]', '', 'g')
        AND NULLIF(btrim(x.customer_name), '') IS NOT NULL
      GROUP BY upper(btrim(x.customer_name))
      HAVING abs(sum(x.qty) - s.qty) < 0.01
    ) matched_customers
  ) split_match ON true
  WHERE s.kind = 'invoiced'
    AND upper(btrim(s.product_code)) IN ('CLN', 'CLINKER')
    AND COALESCE(d.invoice_date, s.report_date) BETWEEN b.fy_start AND b.report_date
    AND NOT EXISTS (
      SELECT 1
      FROM private.cancelled_dispatch_invoices c
      WHERE upper(btrim(c.invoice_no)) = upper(btrim(COALESCE(s.source_ref, '')))
    )
),
grouped AS (
  SELECT
    min(l.customer_name) AS customer_name,
    COALESCE(sum(l.qty) FILTER (WHERE l.sale_date = b.report_date), 0) AS on_date_qty,
    COALESCE(sum(l.qty) FILTER (WHERE l.sale_date >= b.month_start), 0) AS mtd_qty,
    COALESCE(sum(l.qty), 0) AS ytd_qty
  FROM lines l
  CROSS JOIN bounds b
  GROUP BY upper(btrim(l.customer_name))
)
SELECT jsonb_build_object(
  'report_date', p_date,
  'fy_start', (SELECT fy_start FROM bounds),
  'uom', 'MT',
  'rows', COALESCE(
    (SELECT jsonb_agg(to_jsonb(g) ORDER BY customer_name) FROM grouped g),
    '[]'::jsonb
  ),
  'totals', jsonb_build_object(
    'on_date_qty', COALESCE((SELECT sum(on_date_qty) FROM grouped), 0),
    'mtd_qty', COALESCE((SELECT sum(mtd_qty) FROM grouped), 0),
    'ytd_qty', COALESCE((SELECT sum(ytd_qty) FROM grouped), 0)
  )
)
$function$;
