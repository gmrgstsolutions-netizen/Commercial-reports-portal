-- Enforce the agreed packing-bag usage cutoff:
-- 01-Apr-2026 through 18-Nov-2026: preserve uploaded historical actuals.
-- 19-Nov-2026 onward: always use dispatch-derived system calculations.
-- Existing post-cutoff upload rows are intentionally ignored, not deleted.

create or replace function private.packing_bag_usage_daily(p_from date, p_to date)
returns table(
  bag_type_id uuid,
  usage_date date,
  dispatch_consumption numeric,
  dispatch_damages numeric,
  consumption_qty numeric,
  damages_qty numeric,
  has_upload boolean
)
language sql
stable
security definer
set search_path = ''
as $function$
  with dispatch_daily as (
    select b.id as bag_type_id, s.report_date as usage_date,
           sum(s.qty*b.bags_per_mt)::numeric as dispatch_consumption,
           round(sum(s.qty*b.bags_per_mt)*b.damage_rate)::numeric as dispatch_damages
    from public.packing_bag_types b
    join private.report_saved_lines s on s.kind='invoiced'
      and s.report_date between p_from and p_to
      and upper(btrim(s.product_code))=any(b.product_codes)
    left join private.cement_dispatch_details d on upper(btrim(d.invoice_no))=upper(btrim(s.source_ref))
    left join private.cancelled_dispatch_invoices c on upper(btrim(c.invoice_no))=upper(btrim(s.source_ref))
    where b.is_active and c.invoice_no is null
      and (cardinality(b.sales_channels)=0 or upper(btrim(coalesce(d.sales_channel,'')))=any(b.sales_channels))
    group by b.id,s.report_date,b.damage_rate
  ),
  combined as (
    select coalesce(d.bag_type_id,u.bag_type_id) as bag_type_id,
           coalesce(d.usage_date,u.usage_date) as usage_date,
           d.dispatch_consumption,d.dispatch_damages,
           u.consumption_qty as uploaded_consumption,
           u.damages_qty as uploaded_damages,
           (u.id is not null) as has_upload
    from dispatch_daily d
    full outer join public.packing_bag_usage_uploads u
      on u.bag_type_id=d.bag_type_id and u.usage_date=d.usage_date
  )
  select c.bag_type_id,c.usage_date,
         c.dispatch_consumption,c.dispatch_damages,
         case when c.usage_date <= date '2026-11-18'
              then coalesce(c.uploaded_consumption,0)::numeric
              else coalesce(c.dispatch_consumption,0)::numeric end,
         case when c.usage_date <= date '2026-11-18'
              then coalesce(c.uploaded_damages,0)::numeric
              else coalesce(c.dispatch_damages,0)::numeric end,
         coalesce(c.has_upload,false)
  from combined c
  where c.usage_date between p_from and p_to;
$function$;

comment on function private.packing_bag_usage_daily(date,date) is
'Authoritative packing-bag daily usage. Uploaded historical actuals are used through 2026-11-18 inclusive. From 2026-11-19 onward, consumption and damages always use dispatch-derived system calculations; later uploads are ignored.';
