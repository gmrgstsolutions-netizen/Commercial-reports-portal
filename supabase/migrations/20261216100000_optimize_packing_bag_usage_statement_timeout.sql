-- Staging performance fix for packing-bag dispatch derivation.
-- Limit the daily recursive walk to dates after the authoritative stock anchor.
-- Add expression indexes matching the normalized invoice/product joins.
create index if not exists report_saved_lines_bag_product_norm_idx
  on private.report_saved_lines (report_date, upper(btrim(product_code)))
  where kind='invoiced';
create index if not exists report_saved_lines_bag_source_ref_norm_idx
  on private.report_saved_lines (upper(btrim(replace(source_ref, chr(160), ' '))))
  where source_ref is not null and source_ref <> '';
create index if not exists cement_dispatch_details_invoice_norm_idx
  on private.cement_dispatch_details (upper(btrim(replace(invoice_no, chr(160), ' '))));
create index if not exists cancelled_dispatch_invoices_invoice_norm_idx
  on private.cancelled_dispatch_invoices (upper(btrim(replace(invoice_no, chr(160), ' '))));
CREATE OR REPLACE FUNCTION private.packing_bag_usage_daily(p_from date, p_to date)
 RETURNS TABLE(bag_type_id uuid, usage_date date, dispatch_consumption numeric, dispatch_damages numeric, consumption_qty numeric, damages_qty numeric, has_upload boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
with recursive
bags as(select b.id,b.code,b.bags_per_mt,b.damage_rate,b.product_codes,b.sales_channels from public.packing_bag_types b where b.is_active),
anchor as(
 select min(s.as_of_date) as as_of_date,
  coalesce(max(s.closing_balance) filter(where b.code='OPC_WHITE'),0)::numeric white_closing,
  coalesce(max(s.closing_balance) filter(where b.code='OPC_GREY'),0)::numeric grey_closing
 from private.packing_bag_stock_baselines s join public.packing_bag_types b on b.id=s.bag_type_id
 where s.as_of_date=(select min(as_of_date) from private.packing_bag_stock_baselines)
),
dates as(
 select (select as_of_date+1 from anchor) usage_date
 where (select as_of_date+1 from anchor) <= p_to
 union all select d.usage_date+1 from dates d where d.usage_date<p_to
),
dispatch_daily as(
 select b.id bag_type_id,s.report_date usage_date,sum(s.qty*b.bags_per_mt)::numeric dispatch_consumption,
  round(sum(s.qty*b.bags_per_mt)*b.damage_rate)::numeric dispatch_damages
 from bags b join private.report_saved_lines s on s.kind='invoiced'
  and s.report_date between (select min(usage_date) from dates) and p_to
  and upper(btrim(s.product_code))=any(b.product_codes)
 left join private.cement_dispatch_details d
  on upper(btrim(replace(d.invoice_no,chr(160),' ')))=upper(btrim(replace(s.source_ref,chr(160),' ')))
 left join private.cancelled_dispatch_invoices c
  on upper(btrim(replace(c.invoice_no,chr(160),' ')))=upper(btrim(replace(s.source_ref,chr(160),' ')))
 where c.invoice_no is null and (cardinality(b.sales_channels)=0 or upper(btrim(coalesce(d.sales_channel,'')))=any(b.sales_channels))
 group by b.id,s.report_date,b.damage_rate
),
combined as(
 select coalesce(d.bag_type_id,u.bag_type_id) bag_type_id,coalesce(d.usage_date,u.usage_date) usage_date,
  d.dispatch_consumption,d.dispatch_damages,u.consumption_qty uploaded_consumption,u.damages_qty uploaded_damages,
  (u.id is not null) has_upload
 from dispatch_daily d full outer join public.packing_bag_usage_uploads u
  on u.bag_type_id=d.bag_type_id and u.usage_date=d.usage_date
),
base as(
 select b.id bag_type_id,b.code,d.usage_date,b.damage_rate,
  coalesce(c.dispatch_consumption,0)::numeric dispatch_consumption,coalesce(c.dispatch_damages,0)::numeric dispatch_damages,
  case when d.usage_date<=date '2026-11-18' then coalesce(c.uploaded_consumption,0)
       else coalesce(c.uploaded_consumption,c.dispatch_consumption,0) end::numeric consumption_qty,
  case when d.usage_date<=date '2026-11-18' then coalesce(c.uploaded_damages,0)
       else coalesce(c.uploaded_damages,c.dispatch_damages,0) end::numeric damages_qty,
  coalesce(c.has_upload,false) has_upload
 from dates d cross join bags b left join combined c on c.bag_type_id=b.id and c.usage_date=d.usage_date
),
receipts as(
 select r.bag_type_id,r.receipt_date,sum(r.quantity)::numeric qty from public.packing_bag_receipts r
 where r.receipt_date between (select min(usage_date) from dates) and p_to group by r.bag_type_id,r.receipt_date
),
inputs as(
 select d.usage_date,w.consumption_qty white_demand,w.damages_qty white_raw_damage,w.damage_rate white_rate,
  g.consumption_qty grey_base_demand,g.damages_qty grey_raw_damage,g.damage_rate grey_rate,
  coalesce(wr.qty,0)::numeric white_receipts,coalesce(gr.qty,0)::numeric grey_receipts
 from dates d cross join anchor a
 join bags wb on wb.code='OPC_WHITE' join bags gb on gb.code='OPC_GREY'
 join base w on w.bag_type_id=wb.id and w.usage_date=d.usage_date
 join base g on g.bag_type_id=gb.id and g.usage_date=d.usage_date
 left join receipts wr on wr.bag_type_id=wb.id and wr.receipt_date=d.usage_date
 left join receipts gr on gr.bag_type_id=gb.id and gr.receipt_date=d.usage_date
 where d.usage_date>a.as_of_date
),
walk(usage_date,white_consumption,white_damage,white_close,white_overflow,grey_base_consumption,grey_base_damage,
 grey_fallback_consumption,grey_fallback_damage,grey_close,grey_shortage) as(
 select i.usage_date,wa.white_consumption,wd.white_damage,
  greatest(av.white_available-wa.white_consumption-wd.white_damage,0)::numeric,
  greatest(i.white_demand-wa.white_consumption,0)::numeric,
  ga.grey_base_consumption,gd.grey_base_damage,gf.grey_fallback_consumption,gfd.grey_fallback_damage,
  greatest(av.grey_available-ga.grey_base_consumption-gd.grey_base_damage-gf.grey_fallback_consumption-gfd.grey_fallback_damage,0)::numeric,
  greatest(greatest(i.white_demand-wa.white_consumption,0)-gf.grey_fallback_consumption,0)::numeric
 from inputs i cross join anchor a
 cross join lateral(select greatest(a.white_closing+i.white_receipts,0)::numeric white_available,
  greatest(a.grey_closing+i.grey_receipts,0)::numeric grey_available) av
 cross join lateral(select least(i.white_demand,greatest(av.white_available-
  case when i.white_demand>av.white_available then round(least(i.white_demand,av.white_available)*i.white_rate)
       else i.white_raw_damage end,0))::numeric white_consumption) wa
 cross join lateral(select least(case when i.white_demand-wa.white_consumption>0
  then round(wa.white_consumption*i.white_rate) else i.white_raw_damage end,
  greatest(av.white_available-wa.white_consumption,0))::numeric white_damage) wd
 cross join lateral(select least(i.grey_base_demand,greatest(av.grey_available-case when i.grey_base_demand>av.grey_available then round(least(i.grey_base_demand,av.grey_available)*i.grey_rate) else i.grey_raw_damage end,0))::numeric grey_base_consumption) ga
 cross join lateral(select least(case when i.grey_base_demand-ga.grey_base_consumption>0 then round(ga.grey_base_consumption*i.grey_rate) else i.grey_raw_damage end,greatest(av.grey_available-ga.grey_base_consumption,0))::numeric grey_base_damage) gd
 cross join lateral(select least(greatest(i.white_demand-wa.white_consumption,0),
  greatest(av.grey_available-ga.grey_base_consumption-gd.grey_base_damage-
   round(least(greatest(i.white_demand-wa.white_consumption,0),greatest(av.grey_available-ga.grey_base_consumption-gd.grey_base_damage,0))*i.grey_rate),0))::numeric grey_fallback_consumption) gf
 cross join lateral(select least(round(gf.grey_fallback_consumption*i.grey_rate),
  greatest(av.grey_available-ga.grey_base_consumption-gd.grey_base_damage-gf.grey_fallback_consumption,0))::numeric grey_fallback_damage) gfd
 where i.usage_date=a.as_of_date+1
 union all
 select i.usage_date,wa.white_consumption,wd.white_damage,
  greatest(av.white_available-wa.white_consumption-wd.white_damage,0)::numeric,
  greatest(i.white_demand-wa.white_consumption,0)::numeric,
  ga.grey_base_consumption,gd.grey_base_damage,gf.grey_fallback_consumption,gfd.grey_fallback_damage,
  greatest(av.grey_available-ga.grey_base_consumption-gd.grey_base_damage-gf.grey_fallback_consumption-gfd.grey_fallback_damage,0)::numeric,
  greatest(greatest(i.white_demand-wa.white_consumption,0)-gf.grey_fallback_consumption,0)::numeric
 from walk prev join inputs i on i.usage_date=prev.usage_date+1
 cross join lateral(select greatest(prev.white_close+i.white_receipts,0)::numeric white_available,
  greatest(prev.grey_close+i.grey_receipts,0)::numeric grey_available) av
 cross join lateral(select least(i.white_demand,greatest(av.white_available-
  case when i.white_demand>av.white_available then round(least(i.white_demand,av.white_available)*i.white_rate)
       else i.white_raw_damage end,0))::numeric white_consumption) wa
 cross join lateral(select least(case when i.white_demand-wa.white_consumption>0
  then round(wa.white_consumption*i.white_rate) else i.white_raw_damage end,
  greatest(av.white_available-wa.white_consumption,0))::numeric white_damage) wd
 cross join lateral(select least(i.grey_base_demand,greatest(av.grey_available-case when i.grey_base_demand>av.grey_available then round(least(i.grey_base_demand,av.grey_available)*i.grey_rate) else i.grey_raw_damage end,0))::numeric grey_base_consumption) ga
 cross join lateral(select least(case when i.grey_base_demand-ga.grey_base_consumption>0 then round(ga.grey_base_consumption*i.grey_rate) else i.grey_raw_damage end,greatest(av.grey_available-ga.grey_base_consumption,0))::numeric grey_base_damage) gd
 cross join lateral(select least(greatest(i.white_demand-wa.white_consumption,0),
  greatest(av.grey_available-ga.grey_base_consumption-gd.grey_base_damage-
   round(least(greatest(i.white_demand-wa.white_consumption,0),greatest(av.grey_available-ga.grey_base_consumption-gd.grey_base_damage,0))*i.grey_rate),0))::numeric grey_fallback_consumption) gf
 cross join lateral(select least(round(gf.grey_fallback_consumption*i.grey_rate),
  greatest(av.grey_available-ga.grey_base_consumption-gd.grey_base_damage-gf.grey_fallback_consumption,0))::numeric grey_fallback_damage) gfd
),
adjusted as(
 select b.*,w.white_consumption,w.white_damage,w.white_overflow,w.grey_base_consumption,w.grey_base_damage,
  w.grey_fallback_consumption,w.grey_fallback_damage,w.grey_shortage
 from base b left join walk w on w.usage_date=b.usage_date
)
select a.bag_type_id,a.usage_date,
 case when a.code='OPC_WHITE' and a.white_overflow>0 then a.white_consumption+a.white_overflow
      when a.code='OPC_GREY' and a.white_overflow is not null then a.white_overflow
      else a.dispatch_consumption end::numeric,
 case when a.code='OPC_GREY' and a.white_overflow is not null then a.grey_fallback_damage
      else a.dispatch_damages end::numeric,
 case when a.code='OPC_WHITE' and a.white_consumption is not null then a.white_consumption
      when a.code='OPC_GREY' and a.grey_base_consumption is not null then a.grey_base_consumption+a.grey_fallback_consumption
      else a.consumption_qty end::numeric,
 case when a.code='OPC_WHITE' and a.white_damage is not null then a.white_damage
      when a.code='OPC_GREY' and a.grey_base_damage is not null then a.grey_base_damage+a.grey_fallback_damage
      else a.damages_qty end::numeric,
 a.has_upload
from adjusted a where a.usage_date between p_from and p_to;
$function$
