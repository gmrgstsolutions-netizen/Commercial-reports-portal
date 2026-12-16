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
        when b.code='OPC_GREY' and coalesce(ur.dispatch_consumption,0)>coalesce(ur.consumption_qty,0)
          then 'Dispatch-derived · OPC White fallback; insufficient Grey stock'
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
