-- Preserve the full existing ledger calculation, including receipts, FY opening balance,
-- daily stock roll-forward, and OPC White-to-Grey allocation. Only change the source
-- selection after the agreed historical cutoff.
-- 01-Apr-2026 through 18-Nov-2026: uploaded historical actuals remain authoritative.
-- 19-Nov-2026 onward: dispatch-derived system consumption and damages are authoritative.
-- Existing upload rows are retained; post-cutoff rows are ignored by the calculation.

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
             ELSE coalesce(r.dispatch_consumption,0)::numeric END consumption_qty,
        CASE WHEN d.usage_date<=date '2026-11-18' THEN coalesce(r.uploaded_damages,0)::numeric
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
$function$;


comment on function private.packing_bag_usage_daily(date,date) is
'Packing bag usage: uploaded historical actuals through 2026-11-18 inclusive; dispatch-derived system consumption and damages from 2026-11-19 onward. Retains existing FY balance, receipts, stock roll-forward, and OPC White-to-Grey allocation logic.';


-- Historical upload protection: insert missing historical rows only; never overwrite
-- a previously recorded bag-type/date value. Reject all uploads after the cutoff.
CREATE OR REPLACE FUNCTION public.save_packing_bag_usage_upload(p_entries jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private', 'pg_temp'
AS $function$
declare v_saved integer := 0; v_count integer := 0;
begin
  if not private.is_admin() then raise exception 'Only an active administrator can upload consumption and damages'; end if;
  if jsonb_typeof(p_entries) <> 'array' or jsonb_array_length(p_entries)=0 then
    raise exception 'Upload must contain at least one data row';
  end if;
  if jsonb_array_length(p_entries)>10000 then raise exception 'Maximum 10000 rows per upload'; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_entries) as x(bag_type_id uuid, usage_date date, consumption_qty numeric, damages_qty numeric)
    where bag_type_id is null or usage_date is null or usage_date < date '2026-04-01'
      or usage_date > date '2026-11-18' or consumption_qty is null or consumption_qty < 0
      or damages_qty is null or damages_qty < 0
  ) then raise exception 'Each row requires a valid bag type, date from 01-Apr-2026 through 18-Nov-2026, and non-negative consumption and damages'; end if;
  select count(*) into v_count
  from jsonb_to_recordset(p_entries) as x(bag_type_id uuid)
  left join public.packing_bag_types b on b.id=x.bag_type_id and b.is_active
  where b.id is null;
  if v_count>0 then raise exception 'One or more bag types are invalid or inactive'; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_entries) as x(bag_type_id uuid, usage_date date)
    group by bag_type_id,usage_date having count(*)>1
  ) then raise exception 'Duplicate bag type and date rows found in this workbook. Combine them before upload.'; end if;
  insert into public.packing_bag_usage_uploads(bag_type_id,usage_date,consumption_qty,damages_qty,remarks,created_by)
  select x.bag_type_id,x.usage_date,x.consumption_qty,x.damages_qty,nullif(btrim(x.remarks),''),auth.uid()
  from jsonb_to_recordset(p_entries) as x(bag_type_id uuid,usage_date date,consumption_qty numeric,damages_qty numeric,remarks text)
  on conflict (bag_type_id,usage_date) do nothing;
  get diagnostics v_saved=row_count;
  return jsonb_build_object('saved',v_saved,'submitted',jsonb_array_length(p_entries),'mode','insert_only','skipped',jsonb_array_length(p_entries)-v_saved);
end; $function$;


comment on function public.save_packing_bag_usage_upload(jsonb) is
'Accepts historical packing bag actuals only through 2026-11-18. Inserts missing bag-type/date rows and leaves existing historical records unchanged; rejects post-cutoff uploads.';
