-- DRAFT ONLY — DO NOT EXECUTE AGAINST PRODUCTION.
-- Corrected dispatch report RPC source proposal, based on read-only inspection
-- of Production definitions on 2026-12-20.
--
-- Source boundary:
--   Cement from 2026-04-01: use current cement_dispatch_details plus legacy
--   rows unmatched by either nonblank line_key or normalized invoice number.
--   Read-only validation found 35,056 of 35,059 FY rows match the current
--   source exactly (30,053 by line_key and 5,003 by invoice); 3 legacy rows
--   remain unmatched. No matched row had date/product/qty differences.
--   Earlier periods remain legacy-only. Preserve legacy line-key enrichment.
--   Clinker from 2026-04-01: combine current clinker_dispatch_invoices with
--   legacy rows that do NOT match a current row by dispatch date, exact qty,
--   and normalized vehicle number. The read-only comparison found 8,614
--   matched rows, 1,822 legacy-only rows, and 29 current-only rows in the
--   audited period; no duplicate composite keys were found in either source.
--   This hybrid retains legacy-only dispatches while adding the 29 new rows.
--   Clinker before 2026-04-01 remains legacy-only.
--   The composite match must be revalidated on each upload before deployment.
--
-- All public RPC signatures, JSON keys, viewer checks, and permission keys
-- are retained. The private clinker helper remains SECURITY INVOKER.
-- Review against a non-Production database/test fixture before approval.
-- No GRANT, REVOKE, RLS, table, index, or data changes are included.

CREATE OR REPLACE FUNCTION public.get_month_wise_yearly_report(p_fy_start integer)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
DECLARE
  v_start date;
  v_end date;
  v_rows jsonb;
  v_totals jsonb;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = (SELECT auth.uid()) AND is_active AND role IN ('viewer','admin')
  ) THEN
    RAISE EXCEPTION 'Viewer or administrator access required';
  END IF;
  IF p_fy_start NOT BETWEEN 2000 AND 2100 THEN
    RAISE EXCEPTION 'Invalid financial year';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.role = 'viewer'
  ) AND COALESCE(
    (SELECT date_access FROM private.viewer_app_permissions
     WHERE user_id = (SELECT auth.uid())), 'all_dates'
  ) <> 'all_dates' THEN
    RAISE EXCEPTION 'Financial-year summary requires All dates permission';
  END IF;

  v_start := make_date(p_fy_start, 4, 1);
  v_end := make_date(p_fy_start + 1, 4, 1);

  WITH months AS (
    SELECT (v_start + make_interval(months => n))::date AS month_start
    FROM generate_series(0, 11) g(n)
  ),
  cement_lines AS (
    SELECT d.dispatch_date AS report_date, upper(btrim(d.product_code)) AS product_code, d.qty
    FROM private.cement_dispatch_details d
    WHERE p_fy_start >= 2026
      AND d.dispatch_date >= v_start AND d.dispatch_date < v_end
      AND upper(btrim(d.product_code)) NOT IN ('CLN','CLINKER')
      AND NOT EXISTS (
        SELECT 1 FROM private.cancelled_dispatch_invoices c
        WHERE upper(btrim(c.invoice_no)) = upper(btrim(d.invoice_no))
      )
    UNION ALL
    SELECT l.report_date, upper(btrim(l.product_code)), l.qty
    FROM private.report_saved_lines l
    WHERE l.kind = 'invoiced'
      AND l.report_date >= v_start AND l.report_date < v_end
      AND upper(btrim(l.product_code)) NOT IN ('CLN','CLINKER')
      AND (
        p_fy_start < 2026
        OR (
          NOT EXISTS (SELECT 1 FROM private.cement_dispatch_details d
            WHERE d.dispatch_date=l.report_date AND upper(btrim(d.product_code)) NOT IN ('CLN','CLINKER') AND nullif(l.line_key,'') IS NOT NULL AND d.line_key=l.line_key)
          AND NOT EXISTS (SELECT 1 FROM private.cement_dispatch_details d
            WHERE d.dispatch_date=l.report_date AND upper(btrim(d.product_code)) NOT IN ('CLN','CLINKER') AND nullif(l.source_ref,'') IS NOT NULL
              AND upper(btrim(d.invoice_no))=upper(btrim(l.source_ref)))
        )
      )
      AND NOT EXISTS (
        SELECT 1 FROM private.cancelled_dispatch_invoices c
        WHERE upper(btrim(c.invoice_no)) = upper(btrim(coalesce(l.source_ref,'')))
      )
  ),
  clinker_lines AS (
    SELECT d.dispatch_date AS report_date, 'CLN'::text AS product_code, d.qty
    FROM private.clinker_dispatch_invoices d
    WHERE p_fy_start >= 2026
      AND d.dispatch_date >= v_start AND d.dispatch_date < v_end
      AND NOT EXISTS (
        SELECT 1 FROM private.cancelled_dispatch_invoices c
        WHERE upper(btrim(c.invoice_no)) = upper(btrim(d.invoice_no))
      )
    UNION ALL
    SELECT l.report_date, 'CLN'::text, l.qty
    FROM private.report_saved_lines l
    WHERE p_fy_start >= 2026
      AND l.kind = 'invoiced'
      AND l.report_date >= v_start AND l.report_date < v_end
      AND upper(btrim(l.product_code)) IN ('CLN','CLINKER')
      -- Current source rows replace their exact legacy counterpart. Preserve
      -- unmatched legacy rows so partial current uploads cannot erase history.
      AND NOT EXISTS (
        SELECT 1 FROM private.clinker_dispatch_invoices d
        WHERE d.dispatch_date=l.report_date AND d.qty=l.qty
          AND regexp_replace(upper(coalesce(d.vehicle_no,'')),'[^A-Z0-9]','','g')
            =regexp_replace(upper(coalesce(l.truck,'')),'[^A-Z0-9]','','g')
      )
      AND NOT EXISTS (
        SELECT 1 FROM private.cancelled_dispatch_invoices c
        WHERE upper(btrim(c.invoice_no)) = upper(btrim(coalesce(l.source_ref,'')))
      )
    UNION ALL
    SELECT l.report_date, 'CLN'::text, l.qty
    FROM private.report_saved_lines l
    WHERE p_fy_start < 2026
      AND l.kind = 'invoiced'
      AND l.report_date >= v_start AND l.report_date < v_end
      AND upper(btrim(l.product_code)) IN ('CLN','CLINKER')
      AND NOT EXISTS (
        SELECT 1 FROM private.cancelled_dispatch_invoices c
        WHERE upper(btrim(c.invoice_no)) = upper(btrim(coalesce(l.source_ref,'')))
      )
  ),
  all_lines AS (
    SELECT * FROM cement_lines
    UNION ALL
    SELECT * FROM clinker_lines
  ),
  monthly AS (
    SELECT date_trunc('month', report_date)::date AS month_start,
      coalesce(sum(qty) FILTER (WHERE product_code = 'OPC53B'),0) AS opc_bulk,
      coalesce(sum(qty) FILTER (WHERE product_code IN ('OPC','OPC HDP','CEMENT','OPC53H')),0) AS opc_packed,
      coalesce(sum(qty) FILTER (WHERE product_code = 'PPCB'),0) AS ppc_bulk,
      coalesce(sum(qty) FILTER (WHERE product_code IN ('PPC','PPC HDP','PPCH')),0) AS ppc_packed,
      coalesce(sum(qty) FILTER (WHERE product_code = 'PPCL'),0) AS ppc_laminate,
      coalesce(sum(qty) FILTER (WHERE product_code NOT IN ('CLN','CLINKER')),0) AS total_cement,
      coalesce(sum(qty) FILTER (WHERE product_code IN ('CLN','CLINKER')),0) AS clinker
    FROM all_lines
    GROUP BY 1
  ),
  report AS (
    SELECT m.month_start,
      to_char(m.month_start,'Mon-YY') AS month_label,
      coalesce(x.opc_bulk,0) AS opc_bulk,
      coalesce(x.opc_packed,0) AS opc_packed,
      coalesce(x.opc_bulk,0)+coalesce(x.opc_packed,0) AS opc_total,
      coalesce(x.ppc_bulk,0) AS ppc_bulk,
      coalesce(x.ppc_packed,0) AS ppc_packed,
      coalesce(x.ppc_laminate,0) AS ppc_laminate,
      coalesce(x.ppc_bulk,0)+coalesce(x.ppc_packed,0)+coalesce(x.ppc_laminate,0) AS ppc_total,
      coalesce(x.total_cement,0) AS total_cement,
      coalesce(x.clinker,0) AS clinker
    FROM months m LEFT JOIN monthly x USING (month_start)
  )
  SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.month_start),'[]'::jsonb)
  INTO v_rows FROM report r;

  SELECT jsonb_build_object(
    'opc_bulk',coalesce(sum(opc_bulk),0),
    'opc_packed',coalesce(sum(opc_packed),0),
    'opc_total',coalesce(sum(opc_bulk+opc_packed),0),
    'ppc_bulk',coalesce(sum(ppc_bulk),0),
    'ppc_packed',coalesce(sum(ppc_packed),0),
    'ppc_laminate',coalesce(sum(ppc_laminate),0),
    'ppc_total',coalesce(sum(ppc_bulk+ppc_packed+ppc_laminate),0),
    'total_cement',coalesce(sum(total_cement),0),
    'clinker',coalesce(sum(clinker),0)
  ) INTO v_totals
  FROM (
    SELECT
      coalesce(sum(qty) FILTER (WHERE product_code='OPC53B'),0) opc_bulk,
      coalesce(sum(qty) FILTER (WHERE product_code IN ('OPC','OPC HDP','CEMENT','OPC53H')),0) opc_packed,
      coalesce(sum(qty) FILTER (WHERE product_code='PPCB'),0) ppc_bulk,
      coalesce(sum(qty) FILTER (WHERE product_code IN ('PPC','PPC HDP','PPCH')),0) ppc_packed,
      coalesce(sum(qty) FILTER (WHERE product_code='PPCL'),0) ppc_laminate,
      coalesce(sum(qty) FILTER (WHERE product_code NOT IN ('CLN','CLINKER')),0) total_cement,
      coalesce(sum(qty) FILTER (WHERE product_code IN ('CLN','CLINKER')),0) clinker
    FROM (
      SELECT d.dispatch_date report_date, upper(btrim(d.product_code)) product_code, d.qty
      FROM private.cement_dispatch_details d
      WHERE p_fy_start >= 2026 AND d.dispatch_date >= v_start AND d.dispatch_date < v_end
        AND upper(btrim(d.product_code)) NOT IN ('CLN','CLINKER')
        AND NOT EXISTS (SELECT 1 FROM private.cancelled_dispatch_invoices c
          WHERE upper(btrim(c.invoice_no))=upper(btrim(d.invoice_no)))
      UNION ALL
      SELECT l.report_date, upper(btrim(l.product_code)), l.qty
      FROM private.report_saved_lines l
      WHERE l.kind='invoiced'
        AND l.report_date>=v_start AND l.report_date<v_end
        AND upper(btrim(l.product_code)) NOT IN ('CLN','CLINKER')
        AND (
          p_fy_start<2026
          OR (
            NOT EXISTS (SELECT 1 FROM private.cement_dispatch_details d
              WHERE d.dispatch_date=l.report_date AND upper(btrim(d.product_code)) NOT IN ('CLN','CLINKER') AND nullif(l.line_key,'') IS NOT NULL AND d.line_key=l.line_key)
            AND NOT EXISTS (SELECT 1 FROM private.cement_dispatch_details d
              WHERE d.dispatch_date=l.report_date
                AND upper(btrim(d.product_code)) NOT IN ('CLN','CLINKER')
                AND nullif(l.source_ref,'') IS NOT NULL
                AND upper(btrim(d.invoice_no))=upper(btrim(l.source_ref)))
          )
        )
        AND NOT EXISTS (SELECT 1 FROM private.cancelled_dispatch_invoices c
          WHERE upper(btrim(c.invoice_no))=upper(btrim(coalesce(l.source_ref,''))))
      UNION ALL
      SELECT d.dispatch_date,'CLN'::text,d.qty
      FROM private.clinker_dispatch_invoices d
      WHERE p_fy_start>=2026 AND d.dispatch_date>=v_start AND d.dispatch_date<v_end
        AND NOT EXISTS (SELECT 1 FROM private.cancelled_dispatch_invoices c
          WHERE upper(btrim(c.invoice_no))=upper(btrim(d.invoice_no)))
      UNION ALL
      SELECT l.report_date,'CLN'::text,l.qty
      FROM private.report_saved_lines l
      WHERE l.kind='invoiced'
        AND l.report_date>=v_start AND l.report_date<v_end
        AND upper(btrim(l.product_code)) IN ('CLN','CLINKER')
        AND (
          p_fy_start<2026
          OR NOT EXISTS (
            SELECT 1 FROM private.clinker_dispatch_invoices d
            WHERE d.dispatch_date=l.report_date AND d.qty=l.qty
              AND regexp_replace(upper(coalesce(d.vehicle_no,'')),'[^A-Z0-9]','','g')
                =regexp_replace(upper(coalesce(l.truck,'')),'[^A-Z0-9]','','g')
          )
        )
        AND NOT EXISTS (SELECT 1 FROM private.cancelled_dispatch_invoices c
          WHERE upper(btrim(c.invoice_no))=upper(btrim(coalesce(l.source_ref,''))))
    ) all_source
  ) totals;

  RETURN jsonb_build_object(
    'fy_start',p_fy_start,'fy_end',p_fy_start+1,
    'title','DISPATCH SUMMARY FY '||right(p_fy_start::text,2)||'-'||right((p_fy_start+1)::text,2),
    'rows',v_rows,'totals',v_totals
  );
END
$function$;

CREATE OR REPLACE FUNCTION public.get_trade_non_dispatches(p_month date)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
DECLARE
  v_month date;
  v_end date;
  v_rows jsonb;
BEGIN
  PERFORM private.assert_viewer_month_access(p_month);
  IF p_month IS NULL THEN RAISE EXCEPTION 'Select a month'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id=(SELECT auth.uid()) AND is_active AND role IN ('viewer','admin')
  ) THEN RAISE EXCEPTION 'Viewer or administrator access required'; END IF;

  v_month := date_trunc('month',p_month)::date;
  v_end := (v_month + interval '1 month')::date;

  WITH base AS (
    SELECT d.qty,
      coalesce(nullif(upper(btrim(d.state_name)),''),'UNMAPPED STATE') AS state_name,
      coalesce(nullif(upper(btrim(d.district_name)),''),'UNMAPPED DISTRICT') AS district_name,
      coalesce(nullif(upper(btrim(d.sales_channel)),''),'UNMAPPED CHANNEL') AS sales_channel
    FROM private.cement_dispatch_details d
    WHERE v_month >= DATE '2026-04-01'
      AND d.dispatch_date>=v_month AND d.dispatch_date<v_end
      AND upper(btrim(d.product_code)) NOT IN ('CLN','CLINKER')
      AND NOT EXISTS (SELECT 1 FROM private.cancelled_dispatch_invoices c
        WHERE upper(btrim(c.invoice_no))=upper(btrim(d.invoice_no)))
    UNION ALL
    SELECT l.qty,
      coalesce(nullif(upper(btrim(dl.state_name)),''),nullif(upper(btrim(di.state_name)),''),nullif(upper(btrim(l.state_name)),''),'UNMAPPED STATE'),
      coalesce(nullif(upper(btrim(dl.district_name)),''),nullif(upper(btrim(di.district_name)),''),nullif(upper(btrim(l.district_name)),''),'UNMAPPED DISTRICT'),
      coalesce(nullif(upper(btrim(dl.sales_channel)),''),nullif(upper(btrim(di.sales_channel)),''),'UNMAPPED CHANNEL')
    FROM private.report_saved_lines l
    LEFT JOIN private.cement_dispatch_details dl
      ON dl.line_key=l.line_key
      AND nullif(btrim(l.line_key),'') IS NOT NULL
      AND nullif(btrim(dl.line_key),'') IS NOT NULL
      AND dl.dispatch_date=l.report_date
      AND upper(btrim(dl.product_code)) NOT IN ('CLN','CLINKER')
    LEFT JOIN private.cement_dispatch_details di
      ON upper(btrim(di.invoice_no))=upper(btrim(l.source_ref))
      AND nullif(btrim(l.source_ref),'') IS NOT NULL
      AND di.dispatch_date=l.report_date
      AND upper(btrim(di.product_code)) NOT IN ('CLN','CLINKER')
      AND dl.invoice_no IS NULL
    WHERE l.kind='invoiced' AND l.report_date>=v_month AND l.report_date<v_end
      AND upper(btrim(l.product_code)) NOT IN ('CLN','CLINKER')
      AND (
        v_month<DATE '2026-04-01'
        OR (
          NOT EXISTS (SELECT 1 FROM private.cement_dispatch_details d
            WHERE d.dispatch_date=l.report_date AND upper(btrim(d.product_code)) NOT IN ('CLN','CLINKER') AND nullif(l.line_key,'') IS NOT NULL AND d.line_key=l.line_key)
          AND NOT EXISTS (SELECT 1 FROM private.cement_dispatch_details d
            WHERE d.dispatch_date=l.report_date AND upper(btrim(d.product_code)) NOT IN ('CLN','CLINKER') AND nullif(l.source_ref,'') IS NOT NULL
              AND upper(btrim(d.invoice_no))=upper(btrim(l.source_ref)))
        )
      )
      AND NOT EXISTS (SELECT 1 FROM private.cancelled_dispatch_invoices c
        WHERE upper(btrim(c.invoice_no))=upper(btrim(coalesce(l.source_ref,''))))
  ),
  resolved AS (
    SELECT qty,
      coalesce(nullif(state_name,''),'UNMAPPED STATE') AS state_name,
      coalesce(nullif(district_name,''),'UNMAPPED DISTRICT') AS district_name,
      coalesce(nullif(sales_channel,''),'UNMAPPED CHANNEL') AS sales_channel
    FROM base
  )
  SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.state_name,r.district_name),'[]'::jsonb)
  INTO v_rows
  FROM (
    SELECT state_name,district_name,
      coalesce(sum(qty) FILTER (WHERE sales_channel='DLR'),0) dlr,
      coalesce(sum(qty) FILTER (WHERE sales_channel='DTR'),0) dtr,
      coalesce(sum(qty) FILTER (WHERE sales_channel='GODOWN'),0) godown,
      coalesce(sum(qty) FILTER (WHERE sales_channel='INS'),0) ins,
      coalesce(sum(qty) FILTER (WHERE sales_channel='MSP'),0) msp,
      coalesce(sum(qty),0) grand_total
    FROM resolved GROUP BY state_name,district_name
  ) r;

  RETURN jsonb_build_object('month',v_month,'regions',v_rows);
END
$function$;

CREATE OR REPLACE FUNCTION public.get_transporter_dispatch_report(p_date date)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
DECLARE
  v_fy_start date;
  v_cement jsonb;
  v_clinker jsonb;
  v_cement_total jsonb;
  v_clinker_total jsonb;
BEGIN
  PERFORM private.assert_viewer_date_access(p_date);
  IF p_date IS NULL THEN RAISE EXCEPTION 'Select a valid report date'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id=(SELECT auth.uid()) AND p.is_active
      AND (p.role='admin' OR (p.role='viewer' AND EXISTS (
        SELECT 1 FROM private.viewer_report_permissions v
        WHERE v.user_id=p.id AND v.report_key='transporter_dispatch' AND v.allowed
      )))
  ) THEN RAISE EXCEPTION 'Transporter-wise dispatch report permission required'; END IF;

  v_fy_start := make_date(
    CASE WHEN extract(month FROM p_date)>=4 THEN extract(year FROM p_date)::int
         ELSE extract(year FROM p_date)::int-1 END,4,1
  );

  WITH source_rows AS (
    SELECT d.dispatch_date report_date,d.qty,
      coalesce(nullif(btrim(d.transporter_name),''),nullif(btrim(d.transporter_code),''),'Not Available') raw_transporter,
      'CEMENT'::text category
    FROM private.cement_dispatch_details d
    WHERE v_fy_start>=DATE '2026-04-01'
      AND d.dispatch_date BETWEEN v_fy_start AND p_date
      AND upper(btrim(d.product_code)) NOT IN ('CLN','CLINKER')
      AND NOT EXISTS (SELECT 1 FROM private.cancelled_dispatch_invoices c
        WHERE upper(btrim(c.invoice_no))=upper(btrim(d.invoice_no)))
    UNION ALL
    SELECT l.report_date,l.qty,
      coalesce(nullif(btrim(dl.transporter_name),''),nullif(btrim(di.transporter_name),''),
        nullif(btrim(l.carrier_code),''),'Not Available'),'CEMENT'
    FROM private.report_saved_lines l
    LEFT JOIN LATERAL (
      SELECT d.invoice_no,d.transporter_name
      FROM private.cement_dispatch_details d
      WHERE d.line_key=l.line_key AND d.line_key<>''
        AND d.dispatch_date=l.report_date
        AND upper(btrim(d.product_code)) NOT IN ('CLN','CLINKER')
      ORDER BY d.updated_at DESC NULLS LAST LIMIT 1
    ) dl ON true
    LEFT JOIN LATERAL (
      SELECT d.transporter_name
      FROM private.cement_dispatch_details d
      WHERE dl.invoice_no IS NULL
        AND upper(btrim(d.invoice_no))=upper(btrim(l.source_ref))
        AND d.dispatch_date=l.report_date
        AND upper(btrim(d.product_code)) NOT IN ('CLN','CLINKER')
      LIMIT 1
    ) di ON true
    WHERE l.kind='invoiced' AND l.report_date BETWEEN v_fy_start AND p_date
      AND upper(btrim(l.product_code)) NOT IN ('CLN','CLINKER')
      AND (
        v_fy_start<DATE '2026-04-01'
        OR (
          NOT EXISTS (SELECT 1 FROM private.cement_dispatch_details d
            WHERE d.dispatch_date=l.report_date AND upper(btrim(d.product_code)) NOT IN ('CLN','CLINKER') AND nullif(l.line_key,'') IS NOT NULL AND d.line_key=l.line_key)
          AND NOT EXISTS (SELECT 1 FROM private.cement_dispatch_details d
            WHERE d.dispatch_date=l.report_date AND upper(btrim(d.product_code)) NOT IN ('CLN','CLINKER') AND nullif(l.source_ref,'') IS NOT NULL
              AND upper(btrim(d.invoice_no))=upper(btrim(l.source_ref)))
        )
      )
      AND NOT EXISTS (SELECT 1 FROM private.cancelled_dispatch_invoices c
        WHERE upper(btrim(c.invoice_no))=upper(btrim(coalesce(l.source_ref,''))))
  ),
  normalized AS (
    SELECT report_date,qty,
      CASE
        WHEN regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') IN ('OWN','OWNTRANSPORT','OWNOWNTRANSPORT','OWNANDOWNTRANSPORT') THEN 'OWN'
        WHEN regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') IN ('PARTHASARATHITRANSPORTS','PARTHASARATHYTRANSPORTS','PST') THEN 'PST'
        WHEN regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') IN ('PARTHASARATHITRANSPORTSPVTLTD','PARTHASARATHYTRANSPORTSPVTLTD','PSTPL') THEN 'PSTPL'
        WHEN regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') IN ('RAGAVENDRATRANSPORT','RAGHAVENDRATRANSPORT','RVT') THEN 'RVT'
        WHEN regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') IN ('SBTK','SRIBALAJITRANSPORT','SRIBALJITRANSPORT') THEN 'SBT-K'
        WHEN regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') IN ('SBTP','SRIBHUPATHITRANSPORT','SRIBHUPATHITRANSPORTS') THEN 'SBTP'
        WHEN regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') IN ('SRILALITHATRANSPORT','SLT') THEN 'SLT'
        ELSE raw_transporter
      END transporter
    FROM source_rows
  ),
  grouped AS (
    SELECT transporter,
      coalesce(sum(qty) FILTER (WHERE report_date=p_date),0) on_date_qty,
      coalesce(sum(qty) FILTER (WHERE report_date>=date_trunc('month',p_date)::date),0) mtd_qty,
      coalesce(sum(qty),0) ytd_qty
    FROM normalized GROUP BY transporter
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('transporter',transporter,
      'on_date_qty',on_date_qty,'mtd_qty',mtd_qty,'ytd_qty',ytd_qty) ORDER BY transporter)
      FILTER (WHERE upper(btrim(transporter))<>'NOT AVAILABLE'),'[]'::jsonb),
    jsonb_build_object('on_date_qty',coalesce(sum(on_date_qty),0),
      'mtd_qty',coalesce(sum(mtd_qty),0),'ytd_qty',coalesce(sum(ytd_qty),0))
  INTO v_cement,v_cement_total FROM grouped;

  WITH base AS (
    SELECT d.dispatch_date report_date,d.qty,
      coalesce(nullif(btrim(d.transporter_code),''),'Not Available') transporter_code
    FROM private.clinker_dispatch_invoices d
    WHERE v_fy_start>=DATE '2026-04-01'
      AND d.dispatch_date BETWEEN v_fy_start AND p_date
      AND NOT EXISTS (SELECT 1 FROM private.cancelled_dispatch_invoices c
        WHERE upper(btrim(c.invoice_no))=upper(btrim(d.invoice_no)))
    UNION ALL
    SELECT l.report_date,l.qty,coalesce(nullif(btrim(l.carrier_code),''),'Not Available')
    FROM private.report_saved_lines l
    WHERE l.kind='invoiced' AND l.report_date BETWEEN v_fy_start AND p_date
      AND upper(btrim(l.product_code)) IN ('CLN','CLINKER')
      AND (
        v_fy_start<DATE '2026-04-01'
        OR NOT EXISTS (
          SELECT 1 FROM private.clinker_dispatch_invoices d
          WHERE d.dispatch_date=l.report_date AND d.qty=l.qty
            AND regexp_replace(upper(coalesce(d.vehicle_no,'')),'[^A-Z0-9]','','g')
              =regexp_replace(upper(coalesce(l.truck,'')),'[^A-Z0-9]','','g')
        )
      )
      AND NOT EXISTS (SELECT 1 FROM private.cancelled_dispatch_invoices c
        WHERE upper(btrim(c.invoice_no))=upper(btrim(coalesce(l.source_ref,''))))
  ),
  grouped AS (
    SELECT transporter_code,
      coalesce(sum(qty) FILTER (WHERE report_date=p_date),0) on_date_qty,
      coalesce(sum(qty) FILTER (WHERE report_date>=date_trunc('month',p_date)::date),0) mtd_qty,
      coalesce(sum(qty),0) ytd_qty
    FROM base GROUP BY transporter_code
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('transporter_code',transporter_code,
      'on_date_qty',on_date_qty,'mtd_qty',mtd_qty,'ytd_qty',ytd_qty) ORDER BY transporter_code)
      FILTER (WHERE upper(btrim(transporter_code))<>'NOT AVAILABLE'),'[]'::jsonb),
    jsonb_build_object('on_date_qty',coalesce(sum(on_date_qty),0),
      'mtd_qty',coalesce(sum(mtd_qty),0),'ytd_qty',coalesce(sum(ytd_qty),0))
  INTO v_clinker,v_clinker_total FROM grouped;

  RETURN jsonb_build_object('report_date',p_date,'fy_start',v_fy_start,
    'cement_rows',v_cement,'cement_totals',v_cement_total,
    'clinker_rows',v_clinker,'clinker_totals',v_clinker_total);
END
$function$;

CREATE OR REPLACE FUNCTION public.get_transporter_day_wise_report(p_date date)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
DECLARE
  v_products jsonb;
  v_rows jsonb;
  v_totals jsonb;
BEGIN
  PERFORM private.assert_viewer_date_access(p_date);
  IF p_date IS NULL THEN RAISE EXCEPTION 'Select a valid report date'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id=(SELECT auth.uid()) AND p.is_active
      AND (p.role='admin' OR EXISTS (
        SELECT 1 FROM private.viewer_report_permissions v
        WHERE v.user_id=p.id AND v.report_key='transporter_day_wise' AND v.allowed
      ))
  ) THEN RAISE EXCEPTION 'Transporter day-wise report permission required'; END IF;

  WITH source_rows AS (
    SELECT d.product_code,
      coalesce(nullif(btrim(d.product_code),''),'Unknown Product') product_name,
      coalesce(nullif(btrim(d.state_name),''),'Not Available') state_name,
      coalesce(nullif(btrim(d.district_name),''),'Not Available') district_name,
      coalesce(nullif(btrim(d.transporter_name),''),nullif(btrim(d.transporter_code),''),'Not Available') raw_transporter,
      d.qty,'CEMENT'::text category
    FROM private.cement_dispatch_details d
    WHERE p_date>=DATE '2026-04-01' AND d.dispatch_date=p_date
      AND upper(btrim(d.product_code)) NOT IN ('CLN','CLINKER')
      AND NOT EXISTS (SELECT 1 FROM private.cancelled_dispatch_invoices c
        WHERE upper(btrim(c.invoice_no))=upper(btrim(d.invoice_no)))
    UNION ALL
    SELECT l.product_code,coalesce(nullif(btrim(l.product_name),''),nullif(btrim(l.product_code),''),'Unknown Product'),
      coalesce(nullif(btrim(dl.state_name),''),nullif(btrim(di.state_name),''),nullif(btrim(l.state_name),''),'Not Available'),
      coalesce(nullif(btrim(dl.district_name),''),nullif(btrim(di.district_name),''),nullif(btrim(l.district_name),''),'Not Available'),
      coalesce(nullif(btrim(dl.transporter_name),''),nullif(btrim(di.transporter_name),''),nullif(btrim(l.carrier_code),''),'Not Available'),
      l.qty,'CEMENT'
    FROM private.report_saved_lines l
    LEFT JOIN LATERAL (
      SELECT d.invoice_no,d.transporter_name,d.state_name,d.district_name
      FROM private.cement_dispatch_details d
      WHERE d.line_key=l.line_key AND d.line_key<>''
        AND d.dispatch_date=l.report_date
        AND upper(btrim(d.product_code)) NOT IN ('CLN','CLINKER')
      ORDER BY d.updated_at DESC NULLS LAST LIMIT 1
    ) dl ON true
    LEFT JOIN LATERAL (
      SELECT d.transporter_name,d.state_name,d.district_name
      FROM private.cement_dispatch_details d
      WHERE dl.invoice_no IS NULL
        AND upper(btrim(d.invoice_no))=upper(btrim(l.source_ref))
        AND d.dispatch_date=l.report_date
        AND upper(btrim(d.product_code)) NOT IN ('CLN','CLINKER')
      LIMIT 1
    ) di ON true
    WHERE l.kind='invoiced' AND l.report_date=p_date
      AND upper(btrim(l.product_code)) NOT IN ('CLN','CLINKER')
      AND (
        p_date<DATE '2026-04-01'
        OR (
          NOT EXISTS (SELECT 1 FROM private.cement_dispatch_details d
            WHERE d.dispatch_date=l.report_date AND upper(btrim(d.product_code)) NOT IN ('CLN','CLINKER') AND nullif(l.line_key,'') IS NOT NULL AND d.line_key=l.line_key)
          AND NOT EXISTS (SELECT 1 FROM private.cement_dispatch_details d
            WHERE d.dispatch_date=l.report_date AND upper(btrim(d.product_code)) NOT IN ('CLN','CLINKER') AND nullif(l.source_ref,'') IS NOT NULL
              AND upper(btrim(d.invoice_no))=upper(btrim(l.source_ref)))
        )
      )
      AND NOT EXISTS (SELECT 1 FROM private.cancelled_dispatch_invoices c
        WHERE upper(btrim(c.invoice_no))=upper(btrim(coalesce(l.source_ref,''))))
    UNION ALL
    SELECT d.product_code,
      coalesce(nullif(btrim(d.product_code),''),'Unknown Product'),
      coalesce(nullif(btrim(d.state_name),''),nullif(btrim(legacy_meta.state_name),''),'Not Available'),
      coalesce(nullif(btrim(d.district_name),''),nullif(btrim(legacy_meta.district_name),''),'Not Available'),
      coalesce(nullif(btrim(d.transporter_code),''),'Not Available'),
      d.qty,'CLINKER'
    FROM private.clinker_dispatch_invoices d
    LEFT JOIN LATERAL (
      SELECT l.state_name,l.district_name
      FROM private.report_saved_lines l
      WHERE l.kind='invoiced'
        AND upper(btrim(l.product_code)) IN ('CLN','CLINKER')
        AND l.report_date=d.dispatch_date AND l.qty=d.qty
        AND regexp_replace(upper(coalesce(l.truck,'')),'[^A-Z0-9]','','g')
          =regexp_replace(upper(coalesce(d.vehicle_no,'')),'[^A-Z0-9]','','g')
      LIMIT 1
    ) legacy_meta ON true
    WHERE p_date>=DATE '2026-04-01' AND d.dispatch_date=p_date
      AND NOT EXISTS (SELECT 1 FROM private.cancelled_dispatch_invoices c
        WHERE upper(btrim(c.invoice_no))=upper(btrim(d.invoice_no)))
    UNION ALL
    SELECT l.product_code,coalesce(nullif(btrim(l.product_name),''),nullif(btrim(l.product_code),''),'Unknown Product'),
      coalesce(nullif(btrim(l.state_name),''),'Not Available'),
      coalesce(nullif(btrim(l.district_name),''),'Not Available'),
      coalesce(nullif(btrim(l.carrier_code),''),'Not Available'),
      l.qty,'CLINKER'
    FROM private.report_saved_lines l
    WHERE l.kind='invoiced' AND l.report_date=p_date
      AND upper(btrim(l.product_code)) IN ('CLN','CLINKER')
      AND (
        p_date<DATE '2026-04-01'
        OR NOT EXISTS (
          SELECT 1 FROM private.clinker_dispatch_invoices d
          WHERE d.dispatch_date=l.report_date AND d.qty=l.qty
            AND regexp_replace(upper(coalesce(d.vehicle_no,'')),'[^A-Z0-9]','','g')
              =regexp_replace(upper(coalesce(l.truck,'')),'[^A-Z0-9]','','g')
        )
      )
      AND NOT EXISTS (SELECT 1 FROM private.cancelled_dispatch_invoices c
        WHERE upper(btrim(c.invoice_no))=upper(btrim(coalesce(l.source_ref,''))))
  ),
  normalized AS (
    SELECT product_code,product_name,state_name,district_name,qty,category,
      CASE
        WHEN regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') IN ('OWN','OWNTRANSPORT','OWNOWNTRANSPORT','OWNANDOWNTRANSPORT') THEN 'OWN'
        WHEN regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') IN ('PARTHASARATHITRANSPORTS','PARTHASARATHYTRANSPORTS','PST') THEN 'PST'
        WHEN regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') IN ('PARTHASARATHITRANSPORTSPVTLTD','PARTHASARATHYTRANSPORTSPVTLTD','PSTPL') THEN 'PSTPL'
        WHEN regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') IN ('RAGAVENDRATRANSPORT','RAGHAVENDRATRANSPORT','RVT') THEN 'RVT'
        WHEN regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') IN ('SBTK','SRIBALAJITRANSPORT','SRIBALJITRANSPORT') THEN 'SBT-K'
        WHEN regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') IN ('SBTP','SRIBHUPATHITRANSPORT','SRIBHUPATHITRANSPORTS') THEN 'SBTP'
        WHEN regexp_replace(upper(raw_transporter),'[^A-Z0-9]+','','g') IN ('SRILALITHATRANSPORT','SLT') THEN 'SLT'
        ELSE raw_transporter
      END transporter
    FROM source_rows
  ),
  product_list AS (
    SELECT DISTINCT product_code,product_name FROM normalized WHERE category='CEMENT'
  ),
  row_matrix AS (
    SELECT state_name,district_name,transporter,
      coalesce(jsonb_object_agg(product_code,qty_sum) FILTER (WHERE category='CEMENT'),'{}'::jsonb) cement_quantities,
      coalesce(sum(qty_sum) FILTER (WHERE category='CEMENT'),0) cement_total,
      coalesce(sum(qty_sum) FILTER (WHERE category='CLINKER'),0) clinker_qty
    FROM (
      SELECT state_name,district_name,transporter,category,product_code,sum(qty) qty_sum
      FROM normalized
      WHERE upper(btrim(transporter))<>'NOT AVAILABLE'
      GROUP BY state_name,district_name,transporter,category,product_code
    ) x
    GROUP BY state_name,district_name,transporter
  )
  SELECT
    (SELECT coalesce(jsonb_agg(jsonb_build_object('product_code',product_code,'product_name',product_name)
      ORDER BY product_code),'[]'::jsonb) FROM product_list),
    coalesce((SELECT jsonb_agg(jsonb_build_object('state',state_name,'district',district_name,
      'transporter',transporter,'cement_quantities',cement_quantities,
      'cement_total',cement_total,'clinker_qty',clinker_qty)
      ORDER BY state_name,district_name,transporter) FROM row_matrix),'[]'::jsonb),
    (SELECT jsonb_build_object(
      'cement_total',coalesce(sum(qty) FILTER (WHERE category='CEMENT'),0),
      'clinker_total',coalesce(sum(qty) FILTER (WHERE category='CLINKER'),0)
    ) FROM normalized)
  INTO v_products,v_rows,v_totals;

  RETURN jsonb_build_object('report_date',p_date,'products',v_products,'rows',v_rows,'totals',v_totals);
END
$function$;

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
  IF p_date IS NULL THEN RAISE EXCEPTION 'Select a report date'; END IF;
  PERFORM private.assert_viewer_date_access(p_date);
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id=(SELECT auth.uid()) AND is_active AND role IN ('viewer','admin')
  ) THEN RAISE EXCEPTION 'Viewer or administrator access required'; END IF;

  -- Current snapshot is one imported file. Use its latest upload timestamp,
  -- not a stale allocated snapshot in report_saved_lines.
  WITH latest_file AS (
    SELECT max(uploaded_at) AS uploaded_at
    FROM private.dispatch_under_loading_current
  ),
  latest_allocations AS (
    SELECT
      coalesce(nullif(upper(btrim(state_name)),''),'STATE NOT AVAILABLE') state_name,
      coalesce(nullif(upper(btrim(district_name)),''),'DISTRICT NOT AVAILABLE') district_name,
      coalesce(nullif(btrim(order_no),''),'ORDER NOT AVAILABLE') order_no,
      coalesce(nullif(upper(btrim(customer_name)),''),'CUSTOMER NOT AVAILABLE') customer_name,
      coalesce(nullif(upper(btrim(truck_no)),''),'TRUCK NOT AVAILABLE') truck_no,
      upper(btrim(item_code)) product_code,
      qty
    FROM private.dispatch_under_loading_current
    WHERE uploaded_at=(SELECT uploaded_at FROM latest_file)
      AND upper(btrim(packslip_status))='ALLOCATED'
  )
  SELECT jsonb_build_object(
    'report_date',p_date,
    'rows',coalesce(jsonb_agg(to_jsonb(x)
      ORDER BY x.state_name,x.district_name,x.order_no,x.customer_name,x.truck_no),'[]'::jsonb)
  )
  INTO result
  FROM (
    SELECT state_name,district_name,order_no,customer_name,truck_no,
      coalesce(sum(qty) FILTER (WHERE product_code IN ('CLN','CLINKER')),0) clinker,
      coalesce(sum(qty) FILTER (WHERE product_code='OPC53B'),0) opc53b,
      coalesce(sum(qty) FILTER (WHERE product_code='OPC53H'),0) opc53h,
      coalesce(sum(qty) FILTER (WHERE product_code='PPCB'),0) ppcb,
      coalesce(sum(qty) FILTER (WHERE product_code='PPCH'),0) ppch,
      coalesce(sum(qty),0) total
    FROM latest_allocations
    GROUP BY state_name,district_name,order_no,customer_name,truck_no
  ) x;

  RETURN result;
END
$function$;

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
    coalesce(nullif(btrim(s.customer_name),''),nullif(btrim(d.customer_name),''),
      exact_match.customer_name,split_match.customer_name,'Customer unspecified')
  FROM private.report_saved_lines s
  CROSS JOIN bounds b
  LEFT JOIN private.clinker_dispatch_invoices d
    ON d.dispatch_date=s.report_date AND d.qty=s.qty
   AND regexp_replace(upper(coalesce(d.vehicle_no,'')),'[^A-Z0-9]','','g')
     =regexp_replace(upper(coalesce(s.truck,'')),'[^A-Z0-9]','','g')
  LEFT JOIN LATERAL (
    SELECT CASE WHEN count(DISTINCT upper(btrim(x.customer_name)))=1
      THEN min(btrim(x.customer_name)) ELSE NULL END AS customer_name
    FROM private.clinker_dispatch_invoices x
    WHERE x.dispatch_date=s.report_date AND x.qty=s.qty
      AND regexp_replace(upper(coalesce(x.vehicle_no,'')),'[^A-Z0-9]','','g')
        =regexp_replace(upper(coalesce(s.truck,'')),'[^A-Z0-9]','','g')
      AND nullif(btrim(x.customer_name),'') IS NOT NULL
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
      GROUP BY upper(btrim(x.customer_name))
      HAVING abs(sum(x.qty)-s.qty)<0.01
    ) matched_customers
  ) split_match ON true
  WHERE s.kind='invoiced'
    AND upper(btrim(s.product_code)) IN ('CLN','CLINKER')
    AND s.report_date BETWEEN b.fy_start AND b.report_date
    AND (
      p_date<DATE '2026-04-01'
      OR NOT EXISTS (
        SELECT 1 FROM private.clinker_dispatch_invoices current_row
        WHERE current_row.dispatch_date=s.report_date AND current_row.qty=s.qty
          AND regexp_replace(upper(coalesce(current_row.vehicle_no,'')),'[^A-Z0-9]','','g')
            =regexp_replace(upper(coalesce(s.truck,'')),'[^A-Z0-9]','','g')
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

-- END DRAFT. Before approval:
-- 1) Test every RPC against a non-Production database with representative auth claims.
-- 2) Verify FY 2026-27 source totals and cancellation exclusions.
-- 3) Confirm under-loading latest-file replacement semantics against a second upload.
-- 4) Compare all six JSON payloads with the Android 2.1.9 parser contract.
-- 5) Review function ownership, grants, RLS, and SECURITY DEFINER behavior separately.
