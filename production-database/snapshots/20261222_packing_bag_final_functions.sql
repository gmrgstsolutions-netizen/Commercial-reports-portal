-- Canonical final Production Packing Bag function definitions.
-- Includes OPC White -> OPC Grey overflow allocation, non-negative closing
-- balances, and explicit daily stock-shortfall annotations.
-- Actual usage uploads currently end on 2026-11-18; the cutoff is preserved
-- until the missing 2026-11-19 through 2026-12-03 actual usage records are supplied.
-- This is a final-state source snapshot; the applied migration versions are
-- recorded in production-database/README.md.

CREATE OR REPLACE FUNCTION private.packing_bag_usage_daily(p_from date, p_to date)
 RETURNS TABLE(bag_type_id uuid, usage_date date, dispatch_consumption numeric, dispatch_damages numeric, consumption_qty numeric, damages_qty numeric, has_upload boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
WITH RECURSIVE
params AS (
 SELECT make_date(extract(year from p_from)::integer-CASE WHEN extract(month from p_from)<4 THEN 1 ELSE 0 END,4,1) fy_start,p_to upto
),
bag_master AS (
 SELECT b.id,b.code,b.bags_per_mt,b.damage_rate,b.product_codes,b.sales_channels,coalesce(o.quantity,0)::numeric fy_opening
 FROM public.packing_bag_types b CROSS JOIN params p
 LEFT JOIN public.packing_bag_opening_balances o ON o.bag_type_id=b.id AND o.financial_year_start=p.fy_start
 WHERE b.is_active
),
dates AS (SELECT generate_series(p.fy_start,p.upto,interval '1 day')::date usage_date FROM params p),
receipt_daily AS (
 SELECT r.bag_type_id,r.receipt_date,sum(r.quantity)::numeric receipts
 FROM public.packing_bag_receipts r
 WHERE r.receipt_date BETWEEN (SELECT fy_start FROM params) AND (SELECT upto FROM params)
 GROUP BY r.bag_type_id,r.receipt_date
),
dispatch_daily AS (
 SELECT b.id bag_type_id,s.report_date usage_date,
        sum(s.qty*b.bags_per_mt)::numeric dispatch_consumption,
        round(sum(s.qty*b.bags_per_mt)*b.damage_rate)::numeric dispatch_damages
 FROM public.packing_bag_types b
 JOIN private.report_saved_lines s ON s.kind='invoiced'
   AND s.report_date BETWEEN (SELECT fy_start FROM params) AND (SELECT upto FROM params)
   AND s.product_code=ANY(b.product_codes)
 LEFT JOIN private.cement_dispatch_details d ON d.invoice_no=s.source_ref
 LEFT JOIN private.cancelled_dispatch_invoices c ON c.invoice_no=upper(btrim(coalesce(s.source_ref,'')))
 WHERE b.is_active AND c.invoice_no IS NULL
   AND (cardinality(b.sales_channels)=0 OR upper(btrim(coalesce(d.sales_channel,'')))=ANY(b.sales_channels))
 GROUP BY b.id,s.report_date,b.damage_rate,b.bags_per_mt
),
uploaded_daily AS (
 SELECT u.bag_type_id,u.usage_date,u.consumption_qty,u.damages_qty,true has_upload
 FROM public.packing_bag_usage_uploads u
 WHERE u.usage_date BETWEEN (SELECT fy_start FROM params) AND (SELECT upto FROM params)
),
raw_usage AS (
 SELECT coalesce(d.bag_type_id,u.bag_type_id) bag_type_id,coalesce(d.usage_date,u.usage_date) usage_date,
        d.dispatch_consumption,d.dispatch_damages,u.consumption_qty uploaded_consumption,
        u.damages_qty uploaded_damages,coalesce(u.has_upload,false) has_upload
 FROM dispatch_daily d FULL OUTER JOIN uploaded_daily u
 ON u.bag_type_id=d.bag_type_id AND u.usage_date=d.usage_date
),
base_daily AS (
 SELECT b.id bag_type_id,b.code,d.usage_date,
        coalesce(r.dispatch_consumption,0)::numeric dispatch_consumption,
        coalesce(r.dispatch_damages,0)::numeric dispatch_damages,
        CASE WHEN d.usage_date<=date '2026-11-18' THEN coalesce(r.uploaded_consumption,0)::numeric
             ELSE coalesce(r.uploaded_consumption,r.dispatch_consumption,0)::numeric END consumption_qty,
        CASE WHEN d.usage_date<=date '2026-11-18' THEN coalesce(r.uploaded_damages,0)::numeric
             ELSE coalesce(r.uploaded_damages,r.dispatch_damages,0)::numeric END damages_qty,
        coalesce(r.has_upload,false) has_upload
 FROM bag_master b CROSS JOIN dates d
 LEFT JOIN raw_usage r ON r.bag_type_id=b.id AND r.usage_date=d.usage_date
),
white_days AS (
 SELECT row_number() OVER(ORDER BY bd.usage_date)::bigint rn,bd.usage_date,
        bd.consumption_qty base_consumption,bd.damages_qty base_damages,
        coalesce(rd.receipts,0)::numeric receipts,bm.fy_opening
 FROM base_daily bd JOIN bag_master bm ON bm.id=bd.bag_type_id AND bm.code='OPC_WHITE'
 LEFT JOIN receipt_daily rd ON rd.bag_type_id=bd.bag_type_id AND rd.receipt_date=bd.usage_date
),
white_alloc AS (
 SELECT w.rn,w.usage_date,
        least(w.base_consumption,greatest(0,w.fy_opening+w.receipts))::numeric white_consumption,
        least(w.base_damages,greatest(0,greatest(0,w.fy_opening+w.receipts)
          -least(w.base_consumption,greatest(0,w.fy_opening+w.receipts))))::numeric white_damages,
        (w.base_consumption-least(w.base_consumption,greatest(0,w.fy_opening+w.receipts)))::numeric grey_consumption,
        (w.base_damages-least(w.base_damages,greatest(0,greatest(0,w.fy_opening+w.receipts)
          -least(w.base_consumption,greatest(0,w.fy_opening+w.receipts)))))::numeric grey_damages,
        greatest(0,greatest(0,w.fy_opening+w.receipts)
          -least(w.base_consumption,greatest(0,w.fy_opening+w.receipts))
          -least(w.base_damages,greatest(0,greatest(0,w.fy_opening+w.receipts)
            -least(w.base_consumption,greatest(0,w.fy_opening+w.receipts)))))::numeric closing
 FROM white_days w WHERE w.rn=1
 UNION ALL
 SELECT n.rn,n.usage_date,
        least(n.base_consumption,greatest(0,w.closing+n.receipts))::numeric,
        least(n.base_damages,greatest(0,greatest(0,w.closing+n.receipts)
          -least(n.base_consumption,greatest(0,w.closing+n.receipts))))::numeric,
        (n.base_consumption-least(n.base_consumption,greatest(0,w.closing+n.receipts)))::numeric,
        (n.base_damages-least(n.base_damages,greatest(0,greatest(0,w.closing+n.receipts)
          -least(n.base_consumption,greatest(0,w.closing+n.receipts)))))::numeric,
        greatest(0,greatest(0,w.closing+n.receipts)
          -least(n.base_consumption,greatest(0,w.closing+n.receipts))
          -least(n.base_damages,greatest(0,greatest(0,w.closing+n.receipts)
            -least(n.base_consumption,greatest(0,w.closing+n.receipts)))))::numeric
 FROM white_alloc w JOIN white_days n ON n.rn=w.rn+1
),
adjusted AS (
 SELECT bd.bag_type_id,bd.usage_date,
        CASE WHEN bd.code='OPC_GREY' THEN bd.dispatch_consumption+coalesce(wa.grey_consumption,0) ELSE bd.dispatch_consumption END::numeric dispatch_consumption,
        CASE WHEN bd.code='OPC_GREY' THEN bd.dispatch_damages+coalesce(wa.grey_damages,0) ELSE bd.dispatch_damages END::numeric dispatch_damages,
        CASE WHEN bd.code='OPC_WHITE' THEN coalesce(wa.white_consumption,bd.consumption_qty)
             WHEN bd.code='OPC_GREY' THEN bd.consumption_qty+coalesce(wa.grey_consumption,0)
             ELSE bd.consumption_qty END::numeric consumption_qty,
        CASE WHEN bd.code='OPC_WHITE' THEN coalesce(wa.white_damages,bd.damages_qty)
             WHEN bd.code='OPC_GREY' THEN bd.damages_qty+coalesce(wa.grey_damages,0)
             ELSE bd.damages_qty END::numeric damages_qty,
        bd.has_upload
 FROM base_daily bd LEFT JOIN white_alloc wa ON wa.usage_date=bd.usage_date
)
SELECT a.bag_type_id,a.usage_date,a.dispatch_consumption,a.dispatch_damages,a.consumption_qty,a.damages_qty,a.has_upload
FROM adjusted a
WHERE a.usage_date BETWEEN p_from AND p_to
AND (a.dispatch_consumption<>0 OR a.dispatch_damages<>0 OR a.consumption_qty<>0 OR a.damages_qty<>0 OR a.has_upload);
$function$;

CREATE OR REPLACE FUNCTION public.get_packing_bag_ledger(p_from date, p_to date)
 RETURNS TABLE(usage_date date, bag_type_id uuid, bag_code text, bag_name text, item_code text, uom text, opening_balance numeric, receipts_qty numeric, consumption_qty numeric, damages_qty numeric, closing_balance numeric, consumption_source text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_fy_start date;
BEGIN
 IF p_from IS NULL OR p_to IS NULL OR p_from>p_to THEN RAISE EXCEPTION 'Select a valid ledger date range'; END IF;
 IF p_to-p_from>370 THEN RAISE EXCEPTION 'Ledger date range cannot exceed 371 days'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.is_active
   AND p.role IN ('admin','viewer','uploader','dispatch_uploader')) THEN
   RAISE EXCEPTION 'Authorized packing bag access required';
 END IF;
 v_fy_start:=make_date(extract(year from p_from)::integer-CASE WHEN extract(month from p_from)<4 THEN 1 ELSE 0 END,4,1);

 RETURN QUERY
 WITH RECURSIVE dates AS (
   SELECT v_fy_start d UNION ALL SELECT dt.d+1 FROM dates dt WHERE dt.d<p_to
 ),
 bag_master AS (
   SELECT b.id,b.code,b.name,b.item_code,b.uom,b.sort_order,coalesce(o.quantity,0)::numeric fy_opening
   FROM public.packing_bag_types b
   LEFT JOIN public.packing_bag_opening_balances o ON o.bag_type_id=b.id AND o.financial_year_start=v_fy_start
   WHERE b.is_active
 ),
 usage_rows AS (
   SELECT u.bag_type_id,u.usage_date,u.consumption_qty,u.damages_qty,u.has_upload
   FROM private.packing_bag_usage_daily(v_fy_start,p_to) u
 ),
 receipt_rows AS (
   SELECT r.bag_type_id,r.receipt_date,sum(r.quantity)::numeric qty
   FROM public.packing_bag_receipts r WHERE r.receipt_date BETWEEN v_fy_start AND p_to
   GROUP BY r.bag_type_id,r.receipt_date
 ),
 daily_rows AS (
   SELECT dt.d ledger_day,b.id ledger_bag_type_id,b.code ledger_bag_code,b.name ledger_bag_name,
          b.item_code ledger_item_code,b.uom ledger_uom,b.sort_order ledger_sort_order,b.fy_opening ledger_fy_opening,
          coalesce(rr.qty,0)::numeric ledger_receipts_qty,coalesce(ur.consumption_qty,0)::numeric ledger_consumption_qty,
          coalesce(ur.damages_qty,0)::numeric ledger_damages_qty,coalesce(ur.has_upload,false) ledger_has_upload
   FROM dates dt CROSS JOIN bag_master b
   LEFT JOIN usage_rows ur ON ur.bag_type_id=b.id AND ur.usage_date=dt.d
   LEFT JOIN receipt_rows rr ON rr.bag_type_id=b.id AND rr.receipt_date=dt.d
 ),
 balances AS (
   SELECT dr.ledger_day,dr.ledger_bag_type_id,dr.ledger_bag_code,dr.ledger_bag_name,dr.ledger_item_code,
          dr.ledger_uom,dr.ledger_sort_order,dr.ledger_receipts_qty,dr.ledger_consumption_qty,dr.ledger_damages_qty,
          dr.ledger_has_upload,dr.ledger_fy_opening ledger_opening_balance,
          greatest(0,dr.ledger_fy_opening+dr.ledger_receipts_qty-dr.ledger_consumption_qty-dr.ledger_damages_qty)::numeric ledger_closing_balance,
          greatest(0,dr.ledger_consumption_qty+dr.ledger_damages_qty-(dr.ledger_fy_opening+dr.ledger_receipts_qty))::numeric ledger_shortfall
   FROM daily_rows dr WHERE dr.ledger_day=v_fy_start
   UNION ALL
   SELECT dr.ledger_day,dr.ledger_bag_type_id,dr.ledger_bag_code,dr.ledger_bag_name,dr.ledger_item_code,
          dr.ledger_uom,dr.ledger_sort_order,dr.ledger_receipts_qty,dr.ledger_consumption_qty,dr.ledger_damages_qty,
          dr.ledger_has_upload,b.ledger_closing_balance,
          greatest(0,b.ledger_closing_balance+dr.ledger_receipts_qty-dr.ledger_consumption_qty-dr.ledger_damages_qty)::numeric,
          greatest(0,dr.ledger_consumption_qty+dr.ledger_damages_qty-(b.ledger_closing_balance+dr.ledger_receipts_qty))::numeric
   FROM balances b JOIN daily_rows dr ON dr.ledger_bag_type_id=b.ledger_bag_type_id AND dr.ledger_day=b.ledger_day+1
 )
 SELECT bl.ledger_day,bl.ledger_bag_type_id,bl.ledger_bag_code,bl.ledger_bag_name,bl.ledger_item_code,bl.ledger_uom,
        bl.ledger_opening_balance,bl.ledger_receipts_qty,bl.ledger_consumption_qty,bl.ledger_damages_qty,
        bl.ledger_closing_balance,
        (CASE WHEN bl.ledger_day<=date '2026-11-18' AND bl.ledger_has_upload THEN 'Actual upload'
              WHEN bl.ledger_day<=date '2026-11-18' THEN 'No actual upload (production excluded)'
              WHEN bl.ledger_has_upload THEN 'Actual upload' ELSE 'Dispatch-derived' END)
        ||CASE WHEN bl.ledger_shortfall>0 THEN ' | STOCK SHORTFALL '||round(bl.ledger_shortfall,2)::text||' NOS' ELSE '' END
 FROM balances bl WHERE bl.ledger_day BETWEEN p_from AND p_to
 ORDER BY bl.ledger_day,bl.ledger_sort_order,bl.ledger_bag_name;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_packing_bag_stock_statement(p_date date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_fy_start date;v_month_start date;v_result jsonb;
BEGIN
 IF p_date IS NULL THEN RAISE EXCEPTION 'Select a report date'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=auth.uid() AND p.is_active
   AND p.role IN ('admin','viewer','uploader','dispatch_uploader')) THEN
   RAISE EXCEPTION 'Authorized packing bag access required';
 END IF;
 v_fy_start:=make_date(extract(year from p_date)::integer-CASE WHEN extract(month from p_date)<4 THEN 1 ELSE 0 END,4,1);
 v_month_start:=date_trunc('month',p_date)::date;

 WITH ledger AS MATERIALIZED (SELECT * FROM public.get_packing_bag_ledger(v_fy_start,p_date)),
 current_day AS (SELECT * FROM ledger WHERE usage_date=p_date),
 rows AS (
   SELECT c.bag_type_id id,c.bag_code code,c.bag_name name,c.uom,b.sort_order,c.opening_balance,
          c.receipts_qty receipts_od,
          coalesce(sum(l.receipts_qty) FILTER(WHERE l.usage_date>=v_month_start),0) receipts_mtd,
          coalesce(sum(l.receipts_qty),0) receipts_ytd,
          c.consumption_qty consumption_od,
          coalesce(sum(l.consumption_qty) FILTER(WHERE l.usage_date>=v_month_start),0) consumption_mtd,
          coalesce(sum(l.consumption_qty),0) consumption_ytd,
          c.damages_qty damages_od,
          coalesce(sum(l.damages_qty) FILTER(WHERE l.usage_date>=v_month_start),0) damages_mtd,
          coalesce(sum(l.damages_qty),0) damages_ytd,c.closing_balance,
          EXISTS(SELECT 1 FROM public.packing_bag_opening_balances o WHERE o.bag_type_id=c.bag_type_id AND o.financial_year_start=v_fy_start) opening_balance_set,
          c.consumption_source,
          CASE WHEN c.consumption_source LIKE '%STOCK SHORTFALL%' THEN substring(c.consumption_source from 'STOCK SHORTFALL ([0-9.]+) NOS')::numeric ELSE 0 END stock_shortfall_od,
          coalesce(sum(CASE WHEN l.consumption_source LIKE '%STOCK SHORTFALL%' THEN substring(l.consumption_source from 'STOCK SHORTFALL ([0-9.]+) NOS')::numeric ELSE 0 END) FILTER(WHERE l.usage_date>=v_month_start),0) stock_shortfall_mtd,
          coalesce(sum(CASE WHEN l.consumption_source LIKE '%STOCK SHORTFALL%' THEN substring(l.consumption_source from 'STOCK SHORTFALL ([0-9.]+) NOS')::numeric ELSE 0 END),0) stock_shortfall_ytd
   FROM current_day c JOIN ledger l ON l.bag_type_id=c.bag_type_id
   JOIN public.packing_bag_types b ON b.id=c.bag_type_id
   GROUP BY c.bag_type_id,c.bag_code,c.bag_name,c.uom,b.sort_order,c.opening_balance,
     c.receipts_qty,c.consumption_qty,c.damages_qty,c.closing_balance,c.consumption_source
 )
 SELECT jsonb_build_object(
   'report_date',p_date,'financial_year_start',v_fy_start,'month_start',v_month_start,
   'rows',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.sort_order,x.name) FROM rows x),'[]'::jsonb),
   'totals',(SELECT jsonb_build_object(
     'opening_balance',coalesce(sum(opening_balance),0),'receipts_od',coalesce(sum(receipts_od),0),
     'receipts_mtd',coalesce(sum(receipts_mtd),0),'receipts_ytd',coalesce(sum(receipts_ytd),0),
     'consumption_od',coalesce(sum(consumption_od),0),'consumption_mtd',coalesce(sum(consumption_mtd),0),
     'consumption_ytd',coalesce(sum(consumption_ytd),0),'damages_od',coalesce(sum(damages_od),0),
     'damages_mtd',coalesce(sum(damages_mtd),0),'damages_ytd',coalesce(sum(damages_ytd),0),
     'closing_balance',coalesce(sum(closing_balance),0),'stock_shortfall_od',coalesce(sum(stock_shortfall_od),0),
     'stock_shortfall_mtd',coalesce(sum(stock_shortfall_mtd),0),'stock_shortfall_ytd',coalesce(sum(stock_shortfall_ytd),0)
   ) FROM rows)
 ) INTO v_result;
 RETURN v_result;
END;
$function$;
