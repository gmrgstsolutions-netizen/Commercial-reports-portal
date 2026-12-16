-- Apply the OPC White to OPC Grey fallback when White stock is exhausted.
-- Historical uploads through 18-Nov-2026 remain authoritative and unchanged.
-- From 19-Nov onward, dispatch-derived OPC53H INS/MSP demand is allocated to
-- OPC White only up to available stock; the balance is transferred to OPC Grey.
-- Both bag balances are prevented from becoming negative by the allocation.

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
set search_path to ''
as $function$
with recursive
bag_master as (
  select b.id,b.code,b.name,b.bags_per_mt,b.damage_rate,b.product_codes,b.sales_channels
  from public.packing_bag_types b
  where b.is_active
),
anchor as (
  select min(s.as_of_date) as as_of_date,
         coalesce(max(s.closing_balance) filter(where b.code='OPC_WHITE'),0)::numeric as white_closing,
         coalesce(max(s.closing_balance) filter(where b.code='OPC_GREY'),0)::numeric as grey_closing
  from private.packing_bag_stock_baselines s
  join public.packing_bag_types b on b.id=s.bag_type_id
  where s.as_of_date=(select min(as_of_date) from private.packing_bag_stock_baselines)
),
dates as (
  select make_date(extract(year from p_to)::integer -
           case when extract(month from p_to)<4 then 1 else 0 end,4,1) as usage_date
  union all
  select d.usage_date+1 from dates d where d.usage_date<p_to
),
dispatch_daily as (
  select b.id as bag_type_id,s.report_date as usage_date,
         sum(s.qty*b.bags_per_mt)::numeric as dispatch_consumption,
         round(sum(s.qty*b.bags_per_mt)*b.damage_rate)::numeric as dispatch_damages
  from bag_master b
  join private.report_saved_lines s on s.kind='invoiced'
    and s.report_date between (select min(usage_date) from dates) and p_to
    and upper(btrim(s.product_code))=any(b.product_codes)
  left join private.cement_dispatch_details d
    on upper(btrim(replace(d.invoice_no,chr(160),' ')))=upper(btrim(replace(s.source_ref,chr(160),' ')))
  left join private.cancelled_dispatch_invoices c
    on upper(btrim(replace(c.invoice_no,chr(160),' ')))=upper(btrim(replace(s.source_ref,chr(160),' ')))
  where c.invoice_no is null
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
),
base_daily as (
  select b.id as bag_type_id,b.code,d.usage_date,b.damage_rate,
         coalesce(c.dispatch_consumption,0)::numeric as dispatch_consumption,
         coalesce(c.dispatch_damages,0)::numeric as dispatch_damages,
         case when d.usage_date<=date '2026-11-18'
              then coalesce(c.uploaded_consumption,0)
              else coalesce(c.uploaded_consumption,c.dispatch_consumption,0)
         end::numeric as consumption_qty,
         case when d.usage_date<=date '2026-11-18'
              then coalesce(c.uploaded_damages,0)
              else coalesce(c.uploaded_damages,c.dispatch_damages,0)
         end::numeric as damages_qty,
         coalesce(c.has_upload,false) as has_upload
  from dates d
  cross join bag_master b
  left join combined c on c.bag_type_id=b.id and c.usage_date=d.usage_date
),
receipt_daily as (
  select r.bag_type_id,r.receipt_date,sum(r.quantity)::numeric as qty
  from public.packing_bag_receipts r
  where r.receipt_date between (select min(usage_date) from dates) and p_to
  group by r.bag_type_id,r.receipt_date
),
pair_inputs as (
  select d.usage_date,
         w.consumption_qty as white_demand,
         w.damages_qty as white_raw_damages,
         w.damage_rate as white_damage_rate,
         g.consumption_qty as grey_base_demand,
         g.damages_qty as grey_raw_damages,
         g.damage_rate as grey_damage_rate,
         coalesce(wr.qty,0)::numeric as white_receipts,
         coalesce(gr.qty,0)::numeric as grey_receipts
  from dates d
  cross join anchor a
  join bag_master wb on wb.code='OPC_WHITE'
  join bag_master gb on gb.code='OPC_GREY'
  join base_daily w on w.bag_type_id=wb.id and w.usage_date=d.usage_date
  join base_daily g on g.bag_type_id=gb.id and g.usage_date=d.usage_date
  left join receipt_daily wr on wr.bag_type_id=wb.id and wr.receipt_date=d.usage_date
  left join receipt_daily gr on gr.bag_type_id=gb.id and gr.receipt_date=d.usage_date
  where d.usage_date>a.as_of_date
),
walk(
  usage_date,white_available,white_consumption,white_damages,white_close,white_overflow,
  grey_available,grey_base_consumption,grey_base_damages,grey_fallback_consumption,
  grey_fallback_damages,grey_close,grey_shortage
) as (
  select i.usage_date,
         av.white_available,
         wa.white_consumption,
         wd.white_damages,
         greatest(av.white_available-wa.white_consumption-wd.white_damages,0)::numeric,
         wa.white_overflow,
         av.grey_available,
         ga.grey_base_consumption,
         gd.grey_base_damages,
         gf.grey_fallback_consumption,
         gfd.grey_fallback_damages,
         greatest(av.grey_available-ga.grey_base_consumption-gd.grey_base_damages-
                   gf.grey_fallback_consumption-gfd.grey_fallback_damages,0)::numeric,
         greatest(wa.white_overflow-gf.grey_fallback_consumption,0)::numeric
  from pair_inputs i
  cross join anchor a
  cross join lateral (
    select greatest(a.white_closing+i.white_receipts,0)::numeric as white_available,
           greatest(a.grey_closing+i.grey_receipts,0)::numeric as grey_available
  ) av
  cross join lateral (
    select least(i.white_demand,av.white_available)::numeric as white_consumption,
           greatest(i.white_demand-least(i.white_demand,av.white_available),0)::numeric as white_overflow
  ) wa
  cross join lateral (
    select least(
      case when wa.white_overflow>0
           then round(wa.white_consumption*i.white_damage_rate)
           else i.white_raw_damages end,
      greatest(av.white_available-wa.white_consumption,0)
    )::numeric as white_damages
  ) wd
  cross join lateral (
    select least(i.grey_base_demand,av.grey_available)::numeric as grey_base_consumption
  ) ga
  cross join lateral (
    select least(i.grey_raw_damages,
                 greatest(av.grey_available-ga.grey_base_consumption,0))::numeric as grey_base_damages
  ) gd
  cross join lateral (
    select least(wa.white_overflow,
      greatest(av.grey_available-ga.grey_base_consumption-gd.grey_base_damages,0)
    )::numeric as grey_fallback_consumption
  ) gf
  cross join lateral (
    select least(round(gf.grey_fallback_consumption*i.grey_damage_rate),
      greatest(av.grey_available-ga.grey_base_consumption-gd.grey_base_damages-
               gf.grey_fallback_consumption,0)
    )::numeric as grey_fallback_damages
  ) gfd
  where i.usage_date=a.as_of_date+1

  union all

  select i.usage_date,
         av.white_available,
         wa.white_consumption,
         wd.white_damages,
         greatest(av.white_available-wa.white_consumption-wd.white_damages,0)::numeric,
         wa.white_overflow,
         av.grey_available,
         ga.grey_base_consumption,
         gd.grey_base_damages,
         gf.grey_fallback_consumption,
         gfd.grey_fallback_damages,
         greatest(av.grey_available-ga.grey_base_consumption-gd.grey_base_damages-
                   gf.grey_fallback_consumption-gfd.grey_fallback_damages,0)::numeric,
         greatest(wa.white_overflow-gf.grey_fallback_consumption,0)::numeric
  from walk prev
  join pair_inputs i on i.usage_date=prev.usage_date+1
  cross join lateral (
    select greatest(prev.white_close+i.white_receipts,0)::numeric as white_available,
           greatest(prev.grey_close+i.grey_receipts,0)::numeric as grey_available
  ) av
  cross join lateral (
    select least(i.white_demand,av.white_available)::numeric as white_consumption,
           greatest(i.white_demand-least(i.white_demand,av.white_available),0)::numeric as white_overflow
  ) wa
  cross join lateral (
    select least(
      case when wa.white_overflow>0
           then round(wa.white_consumption*i.white_damage_rate)
           else i.white_raw_damages end,
      greatest(av.white_available-wa.white_consumption,0)
    )::numeric as white_damages
  ) wd
  cross join lateral (
    select least(i.grey_base_demand,av.grey_available)::numeric as grey_base_consumption
  ) ga
  cross join lateral (
    select least(i.grey_raw_damages,
                 greatest(av.grey_available-ga.grey_base_consumption,0))::numeric as grey_base_damages
  ) gd
  cross join lateral (
    select least(wa.white_overflow,
      greatest(av.grey_available-ga.grey_base_consumption-gd.grey_base_damages,0)
    )::numeric as grey_fallback_consumption
  ) gf
  cross join lateral (
    select least(round(gf.grey_fallback_consumption*i.grey_damage_rate),
      greatest(av.grey_available-ga.grey_base_consumption-gd.grey_base_damages-
               gf.grey_fallback_consumption,0)
    )::numeric as grey_fallback_damages
  ) gfd
),
adjusted as (
  select b.*,
         w.white_consumption,w.white_damages,w.white_overflow,
         w.grey_base_consumption,w.grey_base_damages,
         w.grey_fallback_consumption,w.grey_fallback_damages,w.grey_shortage
  from base_daily b
  left join walk w on w.usage_date=b.usage_date
)
select a.bag_type_id,a.usage_date,
       case when a.code='OPC_GREY' and a.white_overflow is not null
            then a.white_overflow
            else a.dispatch_consumption end::numeric,
       case when a.code='OPC_GREY' and a.white_overflow is not null
            then a.grey_fallback_damages
            else a.dispatch_damages end::numeric,
       case when a.code='OPC_WHITE' and a.white_consumption is not null
            then a.white_consumption
            when a.code='OPC_GREY' and a.grey_base_consumption is not null
            then a.grey_base_consumption+a.grey_fallback_consumption
            else a.consumption_qty end::numeric,
       case when a.code='OPC_WHITE' and a.white_damages is not null
            then a.white_damages
            when a.code='OPC_GREY' and a.grey_base_damages is not null
            then a.grey_base_damages+a.grey_fallback_damages
            else a.damages_qty end::numeric,
       a.has_upload
from adjusted a
where a.usage_date between p_from and p_to;
$function$;

revoke all on function private.packing_bag_usage_daily(date,date) from public,anon,authenticated;

create or replace function public.get_packing_bag_ledger(p_from date,p_to date)
returns table(
  usage_date date,bag_type_id uuid,bag_code text,bag_name text,item_code text,uom text,
  opening_balance numeric,receipts_qty numeric,consumption_qty numeric,damages_qty numeric,
  closing_balance numeric,consumption_source text
)
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  v_fy_start date;
begin
  if p_from is null or p_to is null or p_from>p_to then raise exception 'Select a valid ledger date range'; end if;
  if p_to-p_from>370 then raise exception 'Ledger date range cannot exceed 371 days'; end if;
  if not exists(select 1 from public.profiles p where p.id=auth.uid() and p.is_active and p.role in ('admin','viewer','uploader','dispatch_uploader')) then raise exception 'Authorized packing bag access required'; end if;
  v_fy_start:=make_date(extract(year from p_from)::integer-case when extract(month from p_from)<4 then 1 else 0 end,4,1);
  return query
  with recursive dates as (
    select v_fy_start d union all select dt.d+1 from dates dt where dt.d<p_to
  ), bag_master as (
    select b.id,b.code,b.name,b.item_code,b.uom,b.sort_order,coalesce(o.quantity,0)::numeric fy_opening
    from public.packing_bag_types b
    left join public.packing_bag_opening_balances o
      on o.bag_type_id=b.id and o.financial_year_start=v_fy_start
    where b.is_active
  ), usage_rows as (
    select u.bag_type_id,u.usage_date,u.dispatch_consumption,u.consumption_qty,u.damages_qty,u.has_upload
    from private.packing_bag_usage_daily(v_fy_start,p_to) u
  ), receipt_rows as (
    select r.bag_type_id,r.receipt_date,sum(r.quantity)::numeric qty
    from public.packing_bag_receipts r
    where r.receipt_date between v_fy_start and p_to
    group by r.bag_type_id,r.receipt_date
  ), daily_rows as (
    select dt.d ledger_day,b.id ledger_bag_type_id,b.code ledger_bag_code,b.name ledger_bag_name,
      b.item_code ledger_item_code,b.uom ledger_uom,b.sort_order ledger_sort_order,b.fy_opening ledger_fy_opening,
      coalesce(rr.qty,0)::numeric ledger_receipts_qty,
      coalesce(ur.consumption_qty,0)::numeric ledger_consumption_qty,
      coalesce(ur.damages_qty,0)::numeric ledger_damages_qty,
      coalesce(ur.dispatch_consumption,0)::numeric ledger_dispatch_consumption,
      coalesce(ur.has_upload,false) ledger_has_upload,
      case
        when dt.d<=date '2026-11-18' and coalesce(ur.has_upload,false) then 'Actual upload'
        when dt.d<=date '2026-11-18' then 'No actual upload (production excluded)'
        when b.code='OPC_WHITE' and coalesce(ur.dispatch_consumption,0)>coalesce(ur.consumption_qty,0)
          then 'Dispatch-derived · excess shifted to OPC Grey'
        when b.code='OPC_GREY' and coalesce(ur.dispatch_consumption,0)>0
          then 'Dispatch-derived · OPC White fallback'
        when coalesce(ur.has_upload,false) then 'Actual upload'
        when exists(select 1 from public.report_uploads ru where ru.report_date=dt.d)
          then 'Dispatch-derived'
        else 'Awaiting dispatch upload'
      end ledger_consumption_source
    from dates dt cross join bag_master b
    left join usage_rows ur on ur.bag_type_id=b.id and ur.usage_date=dt.d
    left join receipt_rows rr on rr.bag_type_id=b.id and rr.receipt_date=dt.d
  ), balances as (
    select dr.*,
      (dr.ledger_fy_opening+coalesce(sum(dr.ledger_receipts_qty-dr.ledger_consumption_qty-dr.ledger_damages_qty)
        over(partition by dr.ledger_bag_type_id order by dr.ledger_day rows between unbounded preceding and 1 preceding),0))::numeric ledger_opening_balance
    from daily_rows dr
  )
  select bl.ledger_day,bl.ledger_bag_type_id,bl.ledger_bag_code,bl.ledger_bag_name,
    bl.ledger_item_code,bl.ledger_uom,bl.ledger_opening_balance,bl.ledger_receipts_qty,
    bl.ledger_consumption_qty,bl.ledger_damages_qty,
    (bl.ledger_opening_balance+bl.ledger_receipts_qty-bl.ledger_consumption_qty-bl.ledger_damages_qty)::numeric,
    bl.ledger_consumption_source
  from balances bl
  where bl.ledger_day between p_from and p_to
  order by bl.ledger_day,bl.ledger_sort_order,bl.ledger_bag_name;
end;
$function$;

revoke all on function public.get_packing_bag_ledger(date,date) from public,anon;
grant execute on function public.get_packing_bag_ledger(date,date) to authenticated;
