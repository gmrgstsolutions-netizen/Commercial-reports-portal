-- Enforce the agreed fresh-date grade allocation across Packing Plant units.
-- Historical grade-wise actuals through 03-Dec-2026 remain authoritative and unchanged.
-- Fresh allocation priority:
--   Packer 1: OPC only
--   Packer 2: remaining OPC first, then PPC
--   Packer 3: remaining PPC first, then any still-unadjusted OPC
--   Bulk Loading: OPC and PPC bulk dispatch
-- Capacity is based on recorded running minutes and the existing minimum TPH target
-- (P1/P2 95, P3 130, Bulk 115); the existing daily adjustment then reconciles
-- running/stoppage hours within each unit's available day.

do $migration$
declare
  v_stop text;
  v_perf text;
  v_start integer;
  v_end integer;
  v_new text;
begin
  -- Patch the source allocation in the stoppage/adjusted-running-hours function.
  v_stop := pg_get_functiondef('public.get_packing_plant_stoppage_report(date,date)'::regprocedure);

  v_start := strpos(v_stop, '  dispatch_day as (');
  v_end := v_start + strpos(substr(v_stop, v_start), '  asset_shifts as (') - 1;
  if v_start = 0 or v_end <= v_start then
    raise exception 'Unexpected dispatch_day CTE in get_packing_plant_stoppage_report; refusing partial update';
  end if;

  v_new := $cte$  dispatch_day as (
    select d.dispatch_date as business_date,
      coalesce(sum(d.qty) filter (where upper(d.product_code) in ('OPC53H')),0)::numeric as opc_bagged_mt,
      coalesce(sum(d.qty) filter (where upper(d.product_code) in ('PPCH','PPCL','PPCSUPERL')),0)::numeric as ppc_bagged_mt,
      coalesce(sum(d.qty) filter (where upper(d.product_code) in ('OPC53H','PPCH','PPCL','PPCSUPERL')),0)::numeric as bagged_mt,
      coalesce(sum(d.qty) filter (where upper(d.product_code) in ('OPC53B','PPCB')),0)::numeric as bulk_mt
    from private.cement_dispatch_details d
    where d.dispatch_date between v_from and v_to
      and upper(d.product_code) in ('OPC53H','PPCH','PPCL','PPCSUPERL','OPC53B','PPCB')
      and not exists (select 1 from private.cancelled_dispatch_invoices c where c.invoice_no=d.invoice_no)
    group by d.dispatch_date
  ),
$cte$;
  v_stop := left(v_stop, v_start - 1) || v_new || substr(v_stop, v_end);

  v_start := strpos(v_stop, '  daily_production as (');
  v_end := v_start + strpos(substr(v_stop, v_start), '  date_asset_capacity as (') - 1;
  if v_start = 0 or v_end <= v_start then
    raise exception 'Unexpected daily_production CTE in get_packing_plant_stoppage_report; refusing partial update';
  end if;

  v_new := $cte$  allocation_capacity as (
    select dd.business_date,
      coalesce(p1.raw_run_min,0)::numeric / 60 * 95 as p1_capacity_mt,
      coalesce(p2.raw_run_min,0)::numeric / 60 * 95 as p2_capacity_mt,
      coalesce(p3.raw_run_min,0)::numeric / 60 * 130 as p3_capacity_mt,
      coalesce(dd.opc_bagged_mt,0)::numeric as opc_bagged_mt,
      coalesce(dd.ppc_bagged_mt,0)::numeric as ppc_bagged_mt
    from dispatch_day dd
    left join daily_run p1 on p1.business_date=dd.business_date and p1.packer_code='P1'
    left join daily_run p2 on p2.business_date=dd.business_date and p2.packer_code='P2'
    left join daily_run p3 on p3.business_date=dd.business_date and p3.packer_code='P3'
  ),
  p1_allocation as (
    select *, least(opc_bagged_mt,p1_capacity_mt) as p1_opc_mt
    from allocation_capacity
  ),
  p2_allocation as (
    select *,
      least(greatest(opc_bagged_mt-p1_opc_mt,0),p2_capacity_mt) as p2_opc_mt
    from p1_allocation
  ),
  ppc_allocation as (
    select *,
      least(ppc_bagged_mt,greatest(p2_capacity_mt-p2_opc_mt,0)) as p2_ppc_mt
    from p2_allocation
  ),
  final_allocation as (
    select *,
      least(greatest(ppc_bagged_mt-p2_ppc_mt,0),p3_capacity_mt) as p3_ppc_mt,
      least(
        greatest(opc_bagged_mt-p1_opc_mt-p2_opc_mt,0),
        greatest(p3_capacity_mt-least(greatest(ppc_bagged_mt-p2_ppc_mt,0),p3_capacity_mt),0)
      ) as p3_opc_mt
    from ppc_allocation
  ),
  daily_production as (
    select dr.business_date,dr.packer_code,
      case
        when dr.packer_code='BULK' then coalesce(dd.bulk_mt,0)
        when dr.packer_code='P1' then coalesce(fa.p1_opc_mt,0)
        when dr.packer_code='P2' then coalesce(fa.p2_opc_mt,0)+coalesce(fa.p2_ppc_mt,0)
        when dr.packer_code='P3' then coalesce(fa.p3_ppc_mt,0)+coalesce(fa.p3_opc_mt,0)
        else 0
      end::numeric as production_mt
    from daily_run dr
    left join dispatch_day dd on dd.business_date=dr.business_date
    left join final_allocation fa on fa.business_date=dr.business_date
  ),
$cte$;
  v_stop := left(v_stop, v_start - 1) || v_new || substr(v_stop, v_end);
  execute v_stop;

  -- Rebuild the grade-wise report rows from the same unit totals so the report
  -- cannot redistribute PPC onto Packer 1 or OPC onto Packer 3 ahead of PPC.
  v_perf := pg_get_functiondef('public.get_packing_plant_performance_report(date,date)'::regprocedure);
  v_start := strpos(v_perf, '  grade_rows as (');
  v_end := v_start + strpos(substr(v_perf, v_start), '  cumulative as (') - 1;
  if v_start = 0 or v_end <= v_start then
    raise exception 'Unexpected grade_rows CTE in get_packing_plant_performance_report; refusing partial update';
  end if;

  v_new := $cte$  daily_allocation_base as (
    select business_date,
      max(bagged_qty) filter (where grade='OPC53') as opc_bagged_mt,
      max(bagged_qty) filter (where grade='PPC') as ppc_bagged_mt,
      max(p1_day_qty) as p1_total_mt,
      max(p2_day_qty) as p2_total_mt,
      max(p3_day_qty) as p3_total_mt
    from base
    group by business_date
  ),
  p1_grade_allocation as (
    select *,least(opc_bagged_mt,p1_total_mt) as p1_opc_mt
    from daily_allocation_base
  ),
  p2_grade_allocation as (
    select *,least(greatest(opc_bagged_mt-p1_opc_mt,0),p2_total_mt) as p2_opc_mt
    from p1_grade_allocation
  ),
  ppc_grade_allocation as (
    select *,least(ppc_bagged_mt,greatest(p2_total_mt-p2_opc_mt,0)) as p2_ppc_mt
    from p2_grade_allocation
  ),
  final_grade_allocation as (
    select *,
      least(greatest(ppc_bagged_mt-p2_ppc_mt,0),p3_total_mt) as p3_ppc_mt,
      least(
        greatest(opc_bagged_mt-p1_opc_mt-p2_opc_mt,0),
        greatest(p3_total_mt-least(greatest(ppc_bagged_mt-p2_ppc_mt,0),p3_total_mt),0)
      ) as p3_opc_mt
    from ppc_grade_allocation
  ),
  grade_rows as (
    select b.*,
      coalesce(h1_qty,case when b.grade='OPC53' then coalesce(a.p1_opc_mt,0) else 0 end) p1_qty,
      coalesce(h2_qty,case when b.grade='OPC53' then coalesce(a.p2_opc_mt,0) else coalesce(a.p2_ppc_mt,0) end) p2_qty,
      coalesce(h3_qty,case when b.grade='OPC53' then coalesce(a.p3_opc_mt,0) else coalesce(a.p3_ppc_mt,0) end) p3_qty,
      coalesce(hb_qty,bulk_qty) bulk_production_qty,
      coalesce(h1_run,case when b.grade='OPC53' then p1_day_run else 0 end) p1_run,
      coalesce(h2_run,case when p2_day_qty>0 then p2_day_run *
        (case when b.grade='OPC53' then coalesce(a.p2_opc_mt,0) else coalesce(a.p2_ppc_mt,0) end)/p2_day_qty else 0 end) p2_run,
      coalesce(h3_run,case when p3_day_qty>0 then p3_day_run *
        (case when b.grade='OPC53' then coalesce(a.p3_opc_mt,0) else coalesce(a.p3_ppc_mt,0) end)/p3_day_qty else 0 end) p3_run,
      coalesce(hb_run,case when bulk_total>0 then bulk_day_run*bulk_qty/bulk_total else 0 end) bulk_run,
      case when h1_run is not null then 0 else case when b.grade='OPC53' then p1_day_stop else 0 end end p1_stop,
      case when h2_run is not null then 0 else case when p2_day_qty>0 then p2_day_stop *
        (case when b.grade='OPC53' then coalesce(a.p2_opc_mt,0) else coalesce(a.p2_ppc_mt,0) end)/p2_day_qty else 0 end end p2_stop,
      case when h3_run is not null then 0 else case when p3_day_qty>0 then p3_day_stop *
        (case when b.grade='OPC53' then coalesce(a.p3_opc_mt,0) else coalesce(a.p3_ppc_mt,0) end)/p3_day_qty else 0 end end p3_stop,
      case when hb_run is not null then 0 else case when bulk_total>0 then bulk_day_stop*bulk_qty/bulk_total else 0 end end bulk_stop
    from base b
    left join final_grade_allocation a using (business_date)
  ),
$cte$;
  v_perf := left(v_perf, v_start - 1) || v_new || substr(v_perf, v_end);
  execute v_perf;

  -- Guardrails: ensure the intended allocation clauses are present in both definitions.
  if position('p1_opc_mt' in pg_get_functiondef('public.get_packing_plant_stoppage_report(date,date)'::regprocedure)) = 0
     or position('p3_ppc_mt' in pg_get_functiondef('public.get_packing_plant_stoppage_report(date,date)'::regprocedure)) = 0
     or position('p1_opc_mt' in pg_get_functiondef('public.get_packing_plant_performance_report(date,date)'::regprocedure)) = 0
     or position('p3_opc_mt' in pg_get_functiondef('public.get_packing_plant_performance_report(date,date)'::regprocedure)) = 0 then
    raise exception 'Packing Plant grade allocation verification failed';
  end if;
end
$migration$;
