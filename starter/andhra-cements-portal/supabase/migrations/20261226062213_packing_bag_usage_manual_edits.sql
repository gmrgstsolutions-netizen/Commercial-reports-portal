-- Administrator-only date-wise packing bag consumption and damages editing.
ALTER TABLE public.packing_bag_usage_uploads
  ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES auth.users(id);

CREATE OR REPLACE FUNCTION public.save_packing_bag_usage_entry(
  p_bag_type_id uuid,
  p_usage_date date,
  p_consumption_qty numeric,
  p_damages_qty numeric
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE v_id uuid;
BEGIN
  IF NOT private.is_admin() THEN
    RAISE EXCEPTION 'Only an active administrator can edit packing bag consumption and damages';
  END IF;
  IF p_bag_type_id IS NULL OR p_usage_date IS NULL
     OR p_usage_date < date '2026-04-01'
     OR p_usage_date > (now() AT TIME ZONE 'Asia/Kolkata')::date
     OR p_consumption_qty IS NULL OR p_damages_qty IS NULL
     OR p_consumption_qty < 0 OR p_damages_qty < 0
     OR p_consumption_qty::text IN ('NaN','Infinity','-Infinity')
     OR p_damages_qty::text IN ('NaN','Infinity','-Infinity') THEN
    RAISE EXCEPTION 'Select a valid date from 01-Apr-2026 through today and enter non-negative finite quantities';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.packing_bag_types b WHERE b.id=p_bag_type_id AND b.is_active) THEN
    RAISE EXCEPTION 'Selected bag type is invalid or inactive';
  END IF;
  INSERT INTO public.packing_bag_usage_uploads
    (bag_type_id,usage_date,consumption_qty,damages_qty,remarks,created_by,updated_by)
  VALUES
    (p_bag_type_id,p_usage_date,p_consumption_qty,p_damages_qty,
     'Manual edit from Packing Bags Stock Statement',(SELECT auth.uid()),(SELECT auth.uid()))
  ON CONFLICT (bag_type_id,usage_date) DO UPDATE
    SET consumption_qty=EXCLUDED.consumption_qty,
        damages_qty=EXCLUDED.damages_qty,
        updated_by=(SELECT auth.uid()),
        updated_at=now()
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('saved',true,'id',v_id,'bag_type_id',p_bag_type_id,'usage_date',p_usage_date);
END;
$function$;

REVOKE ALL ON FUNCTION public.save_packing_bag_usage_entry(uuid,date,numeric,numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_packing_bag_usage_entry(uuid,date,numeric,numeric) TO authenticated;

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
        CASE WHEN d.usage_date<=date '2026-11-18' OR coalesce(r.has_upload,false)
             THEN coalesce(r.uploaded_consumption,0)::numeric
             ELSE coalesce(r.dispatch_consumption,0)::numeric END consumption_qty,
        CASE WHEN d.usage_date<=date '2026-11-18' OR coalesce(r.has_upload,false)
             THEN coalesce(r.uploaded_damages,0)::numeric
             ELSE coalesce(r.dispatch_damages,0)::numeric END damages_qty,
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
$function$

