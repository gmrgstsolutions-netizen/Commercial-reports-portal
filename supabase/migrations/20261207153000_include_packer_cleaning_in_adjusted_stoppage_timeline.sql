-- Include auto-generated Packer Cleaning in the adjusted stoppage timeline.
-- Cleaning stays at its fixed saved duration; other stoppages share the remaining daily stoppage balance.
CREATE OR REPLACE FUNCTION public.get_packing_plant_stoppage_report(p_date_from date DEFAULT NULL::date, p_date_to date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  v_from date := coalesce(p_date_from, date_trunc('month', current_date)::date);
  v_to date := coalesce(p_date_to, current_date);
  v_rows jsonb;
  v_running_rows jsonb;
begin
  if not private.is_active_user() then raise exception 'Active portal account required'; end if;
  if v_from > v_to then raise exception 'From Date must not be after To Date'; end if;
  if v_to - v_from > 1096 then raise exception 'Date range cannot exceed 3 years'; end if;

  with assets(packer_code, asset_name, min_tph, max_tph, asset_order) as (
    values ('P1'::text,'Packer 1'::text,95.0::numeric,102.0::numeric,1),
           ('BULK','Bulk Loading',115.0,120.0,2),
           ('P2','Packer 2',95.0,102.0,3),
           ('P3','Packer 3',130.0,140.0,4)
  ),
  dispatch_day as (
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
  asset_shifts as (
    select s.id as shift_id,s.business_date,s.shift_code,a.packer_code,a.asset_name,
      a.min_tph::numeric as target_tph,
      a.asset_order,
      case s.shift_code when 'A' then 360 when 'B' then 840 when 'C' then 1320 else 0 end as shift_start,
      case when s.shift_code='D' then 1440 else 480 end as shift_capacity
    from public.pp_shifts s cross join assets a
    where s.business_date between v_from and v_to
      and (s.shift_code='D' or (s.shift_code in ('A','B','C') and s.business_date < date '2026-11-24'))
  ),
  raw_run as (
    select shift_id,packer_code,sum(end_minute-start_minute)::numeric as run_min
    from public.pp_running_intervals group by shift_id,packer_code
  ),
  raw_stop as (
    select shift_id,packer_code,sum(end_minute-start_minute)::numeric as stop_min
    from public.pp_stoppages group by shift_id,packer_code
  ),
  daily_run as (
    select a.business_date,a.packer_code,sum(coalesce(r.run_min,0))::numeric as raw_run_min
    from asset_shifts a left join raw_run r on r.shift_id=a.shift_id and r.packer_code=a.packer_code
    group by a.business_date,a.packer_code
  ),
  packer_weights as (
    select business_date,sum(raw_run_min) filter (where packer_code in ('P1','P2','P3'))::numeric as all_packer_run_min
    from daily_run group by business_date
  ),
  allocation_capacity as (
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
    select *, least(opc_bagged_mt,p1_capacity_mt) as p1_opc_mt from allocation_capacity
  ),
  p3_ppc_allocation as (
    select *, least(ppc_bagged_mt,p3_capacity_mt) as p3_ppc_mt from p1_allocation
  ),
  p3_opc_allocation as (
    select *, least(greatest(opc_bagged_mt-p1_opc_mt,0),greatest(p3_capacity_mt-p3_ppc_mt,0)) as p3_opc_mt
    from p3_ppc_allocation
  ),
  p2_opc_allocation as (
    select *, least(greatest(opc_bagged_mt-p1_opc_mt-p3_opc_mt,0),p2_capacity_mt) as p2_opc_mt
    from p3_opc_allocation
  ),
  final_allocation as (
    select *, least(greatest(ppc_bagged_mt-p3_ppc_mt,0),greatest(p2_capacity_mt-p2_opc_mt,0)) as p2_ppc_mt
    from p2_opc_allocation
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
  date_asset_capacity as (
    select a.business_date,a.packer_code,a.asset_name,a.target_tph,a.asset_order,
      sum(a.shift_capacity)::numeric as available_min,
      coalesce(dp.production_mt,0) as production_mt,
      coalesce(case when a.packer_code='BULK' then dd.bulk_mt else dd.bagged_mt end,0) as dispatch_mt,
      sum(coalesce(r.run_min,0))::numeric as raw_day_run_min
    from asset_shifts a
    left join raw_run r on r.shift_id=a.shift_id and r.packer_code=a.packer_code
    left join daily_production dp on dp.business_date=a.business_date and dp.packer_code=a.packer_code
    left join dispatch_day dd on dd.business_date=a.business_date
    group by a.business_date,a.packer_code,a.asset_name,a.target_tph,a.asset_order,dp.production_mt,dd.bulk_mt,dd.bagged_mt
  ),
  daily_adjustment as (
    select d.*,
      case
        when raw_day_run_min>0 and production_mt>0 then
          case when production_mt/(raw_day_run_min/60)<target_tph then production_mt/target_tph*60
               when production_mt/(raw_day_run_min/60)>
                 case packer_code when 'P1' then 102 when 'P2' then 102 when 'P3' then 140 when 'BULK' then 120 end
                 then production_mt/(case packer_code when 'P1' then 102 when 'P2' then 102 when 'P3' then 140 when 'BULK' then 120 end)*60
               else raw_day_run_min end
        else raw_day_run_min end as required_run_min,
      least(available_min,case
        when raw_day_run_min>0 and production_mt>0 then
          case when production_mt/(raw_day_run_min/60)<target_tph then production_mt/target_tph*60
               when production_mt/(raw_day_run_min/60)>
                 case packer_code when 'P1' then 102 when 'P2' then 102 when 'P3' then 140 when 'BULK' then 120 end
                 then production_mt/(case packer_code when 'P1' then 102 when 'P2' then 102 when 'P3' then 140 when 'BULK' then 120 end)*60
               else raw_day_run_min end
        else raw_day_run_min end) as adjusted_run_min,
      case when raw_day_run_min=0 and dispatch_mt>0 then 'NO RUNNING-HOUR BASIS - CANNOT ALLOCATE'
           when raw_day_run_min>0 and production_mt>0 and production_mt/(raw_day_run_min/60)<target_tph then 'ADJUSTED UP TO MINIMUM TPH'
           when raw_day_run_min>0 and production_mt>0 and production_mt/(raw_day_run_min/60)>
             case packer_code when 'P1' then 102 when 'P2' then 102 when 'P3' then 140 when 'BULK' then 120 end then 'ADJUSTED DOWN TO MAXIMUM TPH'
           else 'RECORDED RUNNING HOURS RETAINED' end as adjustment_status
    from date_asset_capacity d
  ),
  shift_targets as (
    select a.*,
      coalesce(r.run_min,0) as raw_shift_run_min,
      coalesce(st.stop_min,0) as raw_shift_stop_min,
      coalesce(da.raw_day_run_min,0) as raw_day_run_min,
      coalesce(da.adjusted_run_min,0) as adjusted_day_run_min,
      coalesce(da.production_mt,0) as daily_production_mt,
      coalesce(da.adjustment_status,'NO DISPATCH / NO DAILY RECORD') as adjustment_status,
      case when coalesce(da.raw_day_run_min,0)>0
        then coalesce(da.adjusted_run_min,0)*coalesce(r.run_min,0)/da.raw_day_run_min
        else 0 end as adjusted_shift_run_min,
      case when coalesce(da.raw_day_run_min,0)>0
        then coalesce(da.production_mt,0)*coalesce(r.run_min,0)/da.raw_day_run_min
        else 0 end as shift_production_mt
    from asset_shifts a
    left join raw_run r on r.shift_id=a.shift_id and r.packer_code=a.packer_code
    left join raw_stop st on st.shift_id=a.shift_id and st.packer_code=a.packer_code
    left join daily_adjustment da on da.business_date=a.business_date and da.packer_code=a.packer_code
  ),
  targets as (
    select s.*,
      greatest(0,shift_capacity-adjusted_shift_run_min) as adjusted_shift_stop_min
    from shift_targets s
  ),
  segments as (
    select t.shift_id,t.business_date,t.shift_code,t.packer_code,t.asset_name,t.target_tph,t.asset_order,t.shift_start,
      t.adjusted_shift_run_min,t.adjusted_shift_stop_min,t.shift_production_mt,t.adjustment_status,
      'RUN'::text as segment_type,i.id::text as segment_id,i.start_minute,i.end_minute,
      i.product_code,null::text as category,null::text as reason_snapshot
    from targets t join public.pp_running_intervals i on i.shift_id=t.shift_id and i.packer_code=t.packer_code
    union all
    select t.shift_id,t.business_date,t.shift_code,t.packer_code,t.asset_name,t.target_tph,t.asset_order,t.shift_start,
      t.adjusted_shift_run_min,t.adjusted_shift_stop_min,t.shift_production_mt,t.adjustment_status,
      'STOP'::text,st.id::text,st.start_minute,st.end_minute,
      null::text,st.category,st.reason_snapshot
    from targets t join public.pp_stoppages st on st.shift_id=t.shift_id and st.packer_code=t.packer_code
    union all
    select t.shift_id,t.business_date,t.shift_code,t.packer_code,t.asset_name,t.target_tph,t.asset_order,t.shift_start,
      t.adjusted_shift_run_min,t.adjusted_shift_stop_min,t.shift_production_mt,t.adjustment_status,
      'CLEAN'::text,d.id::text,
      (extract(epoch from d.start_time)/60)::integer,
      ((extract(epoch from d.start_time)/60)::integer
        + round(d.stoppage_hours*60)::integer
        + case when d.end_time <= d.start_time then 1440 else 0 end),
      null::text,'Process'::text,'Packer Cleaning'::text
    from targets t
    join public.pp_daily_stoppage_reasons d
      on d.business_date=t.business_date and d.asset_name=t.asset_name
     and d.auto_generated=true and lower(trim(d.reason))='packer cleaning'
     and d.start_time is not null and d.end_time is not null
  ),
  segment_totals as (
    select s.*,
      sum(end_minute-start_minute) filter(where segment_type='RUN') over(partition by shift_id,packer_code) as raw_run_min,
      sum(end_minute-start_minute) filter(where segment_type='STOP') over(partition by shift_id,packer_code) as raw_stop_min,
      sum(end_minute-start_minute) filter(where segment_type='CLEAN') over(partition by shift_id,packer_code) as fixed_clean_min
    from segments s
  ),
  scaled as (
    select s.*,
      case when segment_type='RUN' and coalesce(raw_run_min,0)>0
        then (end_minute-start_minute)*adjusted_shift_run_min/raw_run_min
        when segment_type='STOP' and coalesce(raw_stop_min,0)>0
        then (end_minute-start_minute)*greatest(adjusted_shift_stop_min-coalesce(fixed_clean_min,0),0)/raw_stop_min
        when segment_type='CLEAN' then (end_minute-start_minute)::numeric
        else 0 end as adjusted_duration_min
    from segment_totals s
  ),
  positioned as (
    select s.*,
      coalesce(sum(adjusted_duration_min) over(partition by shift_id,packer_code order by start_minute,end_minute,segment_type,segment_id rows between unbounded preceding and 1 preceding),0) as adjusted_start_min,
      sum(adjusted_duration_min) over(partition by shift_id,packer_code order by start_minute,end_minute,segment_type,segment_id rows between unbounded preceding and current row) as adjusted_end_min,
      sum(case when segment_type in ('STOP','CLEAN') then 1 else 0 end) over(partition by shift_id,packer_code order by start_minute,end_minute,segment_id) as stop_number
    from scaled s
  ),
  report_rows as (
    select p.*,
      adjusted_shift_stop_min/60 as shift_stoppage_hours,
      adjusted_shift_run_min/60 as shift_running_hours
    from positioned p
    where segment_type in ('STOP','CLEAN') and adjusted_duration_min > 0.01
    union all
    select t.shift_id,t.business_date,t.shift_code,t.packer_code,t.asset_name,t.target_tph,t.asset_order,t.shift_start,
      t.adjusted_shift_run_min,t.adjusted_shift_stop_min,t.shift_production_mt,t.adjustment_status,
      'STOP'::text,null::text,0,0,null::text,null::text,null::text,0::numeric,0::numeric,0::numeric,0::numeric,0::numeric,0::numeric,null::bigint,
      t.adjusted_shift_stop_min/60,t.adjusted_shift_run_min/60
    from targets t
    where not exists (select 1 from positioned p where p.shift_id=t.shift_id and p.packer_code=t.packer_code and p.segment_type in ('STOP','CLEAN') and p.adjusted_duration_min > 0.01)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'business_date',business_date,'asset_name',asset_name,
    'stop_number',stop_number,
    'stop_time',case when stop_number is null then null when shift_code='D' and round(adjusted_start_min)::int=1440 then '24:00' else to_char(time '00:00'+((shift_start+round(adjusted_start_min)::int)%1440)*interval '1 minute','HH24:MI') end,
    'start_time',case when stop_number is null then null when shift_code='D' and round(adjusted_end_min)::int=1440 then '24:00' else to_char(time '00:00'+((shift_start+round(adjusted_end_min)::int)%1440)*interval '1 minute','HH24:MI') end,
    'duration_hours',round(adjusted_duration_min/60,2),'category',category,
    'stoppage_classification',case when reason_snapshot='Packer Cleaning' then 'Planned' when category is null then null when category='Planned' then 'Planned' else 'Unplanned' end,
    'reason',reason_snapshot,
    'day_stoppage_hours',case when stop_number=1 or stop_number is null then round(shift_stoppage_hours,2) else 0 end,
    'day_running_hours',case when stop_number=1 or stop_number is null then round(shift_running_hours,2) else 0 end,
    'day_running_minutes',case when stop_number=1 or stop_number is null then adjusted_shift_run_min else 0 end,
    'day_production_mt',case when stop_number=1 or stop_number is null then round(shift_production_mt,2) else 0 end,
    'target_tph',case when adjusted_shift_run_min>0 then round(shift_production_mt/(adjusted_shift_run_min/60),2) else target_tph end,'adjustment_status',adjustment_status
  ) order by business_date,case shift_code when 'A' then 1 when 'B' then 2 when 'C' then 3 else 4 end,
    asset_order,adjusted_start_min),'[]'::jsonb)
  , (select coalesce(jsonb_agg(jsonb_build_object(
    'business_date',business_date,'asset_name',asset_name,
 
    'start_time',case when shift_code='D' and round(adjusted_start_min)::int=1440 then '24:00' else to_char(time '00:00'+((shift_start+round(adjusted_start_min)::int)%1440)*interval '1 minute','HH24:MI') end,
    'end_time',case when shift_code='D' and round(adjusted_end_min)::int=1440 then '24:00' else to_char(time '00:00'+((shift_start+round(adjusted_end_min)::int)%1440)*interval '1 minute','HH24:MI') end,
    'duration_hours',round(adjusted_duration_min/60,2),
    'target_tph',case when adjusted_shift_run_min>0 then round(shift_production_mt/(adjusted_shift_run_min/60),2) else target_tph end,'adjustment_status',adjustment_status
  ) order by business_date,case shift_code when 'A' then 1 when 'B' then 2 when 'C' then 3 else 4 end,asset_order,adjusted_start_min),'[]'::jsonb)
    from positioned where segment_type='RUN' and adjusted_duration_min > 0.01)
  into v_rows,v_running_rows from report_rows;

  -- Historical month-sheet aggregates replace only placeholder days; actual logged stoppages remain authoritative.
  v_rows := (
    select coalesce(jsonb_agg(x.value order by (x.value->>'business_date'), (x.value->>'asset_name')), '[]'::jsonb)
    from jsonb_array_elements(coalesce(v_rows,'[]'::jsonb)) x(value)
    where not (
      coalesce(x.value->>'stop_number','')=''
      and exists (
        select 1 from public.packing_plant_historical_stoppage_summary_daily hs
        where hs.business_date=(x.value->>'business_date')::date
          and hs.asset_name=x.value->>'asset_name'
      )
    )
  ) || coalesce((
    with historical as (
      select hs.*, hr.stoppage_reason, hr.stoppage_hours,
        row_number() over(partition by hs.business_date,hs.asset_name order by hr.stoppage_reason nulls first) as rn
      from public.packing_plant_historical_stoppage_summary_daily hs
      left join public.packing_plant_historical_stoppage_reason_daily hr
        on hr.business_date=hs.business_date and hr.asset_name=hs.asset_name
      where hs.business_date between v_from and v_to
        and not exists (
          select 1 from jsonb_array_elements(coalesce(v_rows,'[]'::jsonb)) existing(value)
          where existing.value->>'business_date'=hs.business_date::text
            and existing.value->>'asset_name'=hs.asset_name
            and existing.value->>'stop_number' is not null
        )
    )
    select jsonb_agg(jsonb_build_object(
      'business_date',business_date,'asset_name',asset_name,
      'stop_number',rn,
      'stop_time',null,'start_time',null,
      'duration_hours',coalesce(stoppage_hours,0),
      'category','Historical Aggregate','stoppage_classification',null,
      'reason',coalesce(stoppage_reason,'No stoppage recorded'),
      'day_stoppage_hours',case when rn=1 then total_stoppage_hours else 0 end,
      'day_running_hours',case when rn=1 then running_hours else 0 end,
      'day_production_mt',case when rn=1 then coalesce(dispatch_mt,0) else 0 end,
      'target_tph',null,'adjustment_status','HISTORICAL AGGREGATE - TIMES NOT RECORDED'
    ) order by business_date,asset_name,rn)
    from historical
  ), '[]'::jsonb);

  return jsonb_build_object('report_key','daily_stoppage','date_from',v_from,'date_to',v_to,'rows',v_rows,'running_rows',v_running_rows);
end;
$function$
