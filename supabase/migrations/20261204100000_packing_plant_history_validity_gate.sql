-- Only use a historical upload date when all 8 grade/asset rows are present
-- and every asset's combined OPC + PPC running hours are within 24:00.
-- This keeps previously saved malformed/incomplete imports off the new calculation path
-- until the administrator re-uploads corrected actuals.

CREATE OR REPLACE FUNCTION public.get_packing_plant_performance_report(p_date_from date DEFAULT NULL::date, p_date_to date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  v_from date := coalesce(p_date_from, date_trunc('month', current_date)::date);
  v_to date := coalesce(p_date_to, current_date);
  v_fy_start date;
  v_rows jsonb;
begin
  if not private.is_active_user() then raise exception 'Active portal account required'; end if;
  if v_from > v_to then raise exception 'From Date must not be after To Date'; end if;
  if v_to - v_from > 1096 then raise exception 'Date range cannot exceed 3 years'; end if;
  v_fy_start := case when extract(month from v_from)>=4
    then make_date(extract(year from v_from)::int,4,1)
    else make_date(extract(year from v_from)::int-1,4,1) end;

  with dates as (
    select generate_series(v_from,v_to,interval '1 day')::date business_date
  ),
  dispatch_daily as (
    select d.dispatch_date business_date,
      case when upper(d.product_code) in ('OPC53H','OPC53B') then 'OPC53'
           when upper(d.product_code) in ('PPCH','PPCL','PPCB') then 'PPC' end grade,
      coalesce(sum(d.qty) filter(where upper(d.product_code) in ('OPC53H','PPCH','PPCL')),0)::numeric bagged_qty,
      coalesce(sum(d.qty) filter(where upper(d.product_code) in ('OPC53B','PPCB')),0)::numeric bulk_qty
    from private.cement_dispatch_details d
    where d.dispatch_date between v_fy_start and v_to
      and upper(d.product_code) in ('OPC53H','PPCH','PPCL','OPC53B','PPCB')
      and not exists(select 1 from private.cancelled_dispatch_invoices c where c.invoice_no=d.invoice_no)
    group by d.dispatch_date,2
  ),
  dispatch_totals as (
    select business_date,sum(bagged_qty) bagged_total,sum(bulk_qty) bulk_total
    from dispatch_daily group by business_date
  ),
  asset_day as (
    select (x->>'business_date')::date business_date,
      x->>'asset_name' asset_name,
      sum(coalesce((x->>'day_production_mt')::numeric,0)) production_mt,
      sum(coalesce((x->>'day_running_hours')::numeric,0)) running_hours,
      sum(coalesce((x->>'day_stoppage_hours')::numeric,0)) stoppage_hours
    from jsonb_array_elements(public.get_packing_plant_stoppage_report(v_fy_start,v_to)->'rows') x
    where coalesce(x->>'stop_number','') in ('1','')
    group by 1,2
  ),
  history_complete_dates as (
    select business_date
    from (
      select business_date,asset_name,count(*) grade_count,sum(running_hours) section_run_hours
      from public.packing_plant_grade_performance_daily
      where business_date between v_fy_start and v_to
        and business_date < date '2026-12-04'
      group by business_date,asset_name
    ) section_checks
    group by business_date
    having count(*) = 4 and sum(grade_count) = 8 and max(section_run_hours) <= 24
  ),
  history as (
    select h.business_date,h.asset_name,h.grade,h.production_mt,h.running_hours
    from public.packing_plant_grade_performance_daily h
    join history_complete_dates d using (business_date)
  ),
  base as (
    select dt.business_date,g.grade,
      coalesce(dd.bagged_qty,0) bagged_qty,coalesce(dd.bulk_qty,0) bulk_qty,
      coalesce(t.bagged_total,0) bagged_total,coalesce(t.bulk_total,0) bulk_total,
      coalesce(p1.production_mt,0) p1_day_qty,coalesce(p1.running_hours,0) p1_day_run,coalesce(p1.stoppage_hours,0) p1_day_stop,
      coalesce(p2.production_mt,0) p2_day_qty,coalesce(p2.running_hours,0) p2_day_run,coalesce(p2.stoppage_hours,0) p2_day_stop,
      coalesce(p3.production_mt,0) p3_day_qty,coalesce(p3.running_hours,0) p3_day_run,coalesce(p3.stoppage_hours,0) p3_day_stop,
      coalesce(bl.production_mt,0) bulk_day_qty,coalesce(bl.running_hours,0) bulk_day_run,coalesce(bl.stoppage_hours,0) bulk_day_stop,
      h1.production_mt h1_qty,h1.running_hours h1_run,
      h2.production_mt h2_qty,h2.running_hours h2_run,
      h3.production_mt h3_qty,h3.running_hours h3_run,
      hb.production_mt hb_qty,hb.running_hours hb_run
    from dates dt cross join (values('OPC53'::text),('PPC'::text)) g(grade)
    left join dispatch_daily dd on dd.business_date=dt.business_date and dd.grade=g.grade
    left join dispatch_totals t on t.business_date=dt.business_date
    left join asset_day p1 on p1.business_date=dt.business_date and p1.asset_name='Packer 1'
    left join asset_day p2 on p2.business_date=dt.business_date and p2.asset_name='Packer 2'
    left join asset_day p3 on p3.business_date=dt.business_date and p3.asset_name='Packer 3'
    left join asset_day bl on bl.business_date=dt.business_date and bl.asset_name='Bulk Loading'
    left join history h1 on h1.business_date=dt.business_date and h1.asset_name='Packer 1' and h1.grade=g.grade
    left join history h2 on h2.business_date=dt.business_date and h2.asset_name='Packer 2' and h2.grade=g.grade
    left join history h3 on h3.business_date=dt.business_date and h3.asset_name='Packer 3' and h3.grade=g.grade
    left join history hb on hb.business_date=dt.business_date and hb.asset_name='Bulk Loading' and hb.grade=g.grade
  ),
  grade_rows as (
    select b.*,
      coalesce(h1_qty,case when bagged_total>0 then p1_day_qty*bagged_qty/bagged_total else 0 end) p1_qty,
      coalesce(h2_qty,case when bagged_total>0 then p2_day_qty*bagged_qty/bagged_total else 0 end) p2_qty,
      coalesce(h3_qty,case when bagged_total>0 then p3_day_qty*bagged_qty/bagged_total else 0 end) p3_qty,
      coalesce(hb_qty,bulk_qty) bulk_production_qty,
      coalesce(h1_run,case when bagged_total>0 then p1_day_run*bagged_qty/bagged_total else 0 end) p1_run,
      coalesce(h2_run,case when bagged_total>0 then p2_day_run*bagged_qty/bagged_total else 0 end) p2_run,
      coalesce(h3_run,case when bagged_total>0 then p3_day_run*bagged_qty/bagged_total else 0 end) p3_run,
      coalesce(hb_run,case when bulk_total>0 then bulk_day_run*bulk_qty/bulk_total else 0 end) bulk_run,
      case when h1_run is not null then 0 else case when bagged_total>0 then p1_day_stop*bagged_qty/bagged_total else 0 end end p1_stop,
      case when h2_run is not null then 0 else case when bagged_total>0 then p2_day_stop*bagged_qty/bagged_total else 0 end end p2_stop,
      case when h3_run is not null then 0 else case when bagged_total>0 then p3_day_stop*bagged_qty/bagged_total else 0 end end p3_stop,
      case when hb_run is not null then 0 else case when bulk_total>0 then bulk_day_stop*bulk_qty/bulk_total else 0 end end bulk_stop
    from base b
  ),
  cumulative as (
    select gr.*,
      bagged_qty+bulk_qty on_date,
      coalesce((select sum(d.bagged_qty+d.bulk_qty) from dispatch_daily d
        where d.grade=gr.grade and d.business_date between date_trunc('month',gr.business_date)::date and gr.business_date),0) mtd,
      coalesce((select sum(d.bagged_qty+d.bulk_qty) from dispatch_daily d
        where d.grade=gr.grade and d.business_date between v_fy_start and gr.business_date),0) ytd
    from grade_rows gr
  ),
  output_rows as (
    select business_date,1 sort_order,grade,
      p1_qty,p1_run,p1_stop,p2_qty,p2_run,p2_stop,p3_qty,p3_run,p3_stop,
      bulk_production_qty,bulk_run,bulk_stop,
      p1_qty+p2_qty+p3_qty+bulk_production_qty total_dispatch_qty,on_date,mtd,ytd
    from cumulative
    union all
    select business_date,2,'Total',
      sum(p1_qty),sum(p1_run),case when bool_or(h1_run is not null) then greatest(0,24-sum(p1_run)) else sum(p1_stop) end,
      sum(p2_qty),sum(p2_run),case when bool_or(h2_run is not null) then greatest(0,24-sum(p2_run)) else sum(p2_stop) end,
      sum(p3_qty),sum(p3_run),case when bool_or(h3_run is not null) then greatest(0,24-sum(p3_run)) else sum(p3_stop) end,
      sum(bulk_production_qty),sum(bulk_run),case when bool_or(hb_run is not null) then greatest(0,24-sum(bulk_run)) else sum(bulk_stop) end,
      sum(p1_qty+p2_qty+p3_qty+bulk_production_qty),sum(on_date),sum(mtd),sum(ytd)
    from cumulative group by business_date
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'business_date',business_date,'grade',grade,
    'p1_qty',round(p1_qty,2),'p1_running_hours',round(p1_run,2),'p1_stoppage_hours',round(p1_stop,2),
    'p2_qty',round(p2_qty,2),'p2_running_hours',round(p2_run,2),'p2_stoppage_hours',round(p2_stop,2),
    'p3_qty',round(p3_qty,2),'p3_running_hours',round(p3_run,2),'p3_stoppage_hours',round(p3_stop,2),
    'bulk_qty',round(bulk_production_qty,2),'bulk_running_hours',round(bulk_run,2),'bulk_stoppage_hours',round(bulk_stop,2),
    'total_dispatch_qty',round(total_dispatch_qty,2),'on_date',round(on_date,2),'mtd',round(mtd,2),'ytd',round(ytd,2),
    'p1_tph',case when p1_run>0 then round(p1_qty/p1_run,2) else 0 end,
    'p2_tph',case when p2_run>0 then round(p2_qty/p2_run,2) else 0 end,
    'p3_tph',case when p3_run>0 then round(p3_qty/p3_run,2) else 0 end,
    'bulk_tph',case when bulk_run>0 then round(bulk_production_qty/bulk_run,2) else 0 end
  ) order by business_date,sort_order),'[]'::jsonb)
  into v_rows from output_rows;
  return jsonb_build_object('report_key','packing_plant_performance_daywise','date_from',v_from,'date_to',v_to,'rows',v_rows);
end;
$function$;
revoke all on function public.get_packing_plant_performance_report(date,date) from public;
grant execute on function public.get_packing_plant_performance_report(date,date) to authenticated;

CREATE OR REPLACE FUNCTION public.get_packing_plant_daily_stoppage_report(p_date_from date DEFAULT NULL::date, p_date_to date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
declare
  v_from date := coalesce(p_date_from,date_trunc('month',current_date)::date);
  v_to date := coalesce(p_date_to,current_date);
  v_source jsonb;
  v_rows jsonb;
begin
  if not private.is_active_user() then
    raise exception 'Active portal account required';
  end if;
  if v_from > v_to then raise exception 'From Date must not be after To Date'; end if;
  if v_to-v_from > 1096 then raise exception 'Date range cannot exceed 3 years'; end if;

  -- Use the adjusted stop intervals as the single source of truth.
  v_source := public.get_packing_plant_stoppage_report(v_from,v_to)->'rows';

  with src as (
    select
      (x->>'business_date')::date business_date,
      x->>'asset_name' asset_name,
      nullif(x->>'stop_number','')::integer source_stop_number,
      nullif(x->>'stop_time','') stop_time,
      nullif(x->>'start_time','') start_time,
      coalesce(nullif(x->>'duration_hours','')::numeric,0) source_duration,
      nullif(x->>'category','') category,
      nullif(x->>'stoppage_classification','') stoppage_classification,
      nullif(x->>'reason','') reason,
      nullif(x->>'day_stoppage_hours','')::numeric day_stoppage_hours,
      nullif(x->>'day_running_hours','')::numeric day_running_hours,
      nullif(x->>'day_production_mt','')::numeric day_production_mt,
      nullif(x->>'target_tph','')::numeric target_tph,
      nullif(x->>'adjustment_status','') adjustment_status
    from jsonb_array_elements(coalesce(v_source,'[]'::jsonb)) x
    where (x->>'business_date')::date between v_from and v_to
  ),
  daily_source as (
    select business_date,asset_name,
      round(sum(coalesce(day_stoppage_hours,0)) filter(where source_stop_number=1 or source_stop_number is null),2) day_stop,
      round(sum(coalesce(day_running_hours,0)) filter(where source_stop_number=1 or source_stop_number is null),2) day_run,
      round(sum(coalesce(day_production_mt,0)) filter(where source_stop_number=1 or source_stop_number is null),2) day_prod,
      max(target_tph) target_tph,
      string_agg(distinct adjustment_status,'; ') adjustment_status
    from src
    group by business_date,asset_name
  ),
  history_complete_dates as (
    select business_date
    from (
      select business_date,asset_name,count(*) grade_count,sum(running_hours) section_run_hours
      from public.packing_plant_grade_performance_daily
      where business_date between v_from and v_to
        and business_date < date '2026-12-04'
      group by business_date,asset_name
    ) section_checks
    group by business_date
    having count(*) = 4 and sum(grade_count) = 8 and max(section_run_hours) <= 24
  ),
  history_daily as (
    select h.business_date,h.asset_name,
      sum(h.running_hours)::numeric day_run,
      greatest(0,24-sum(h.running_hours))::numeric day_stop,
      sum(h.production_mt)::numeric day_prod
    from public.packing_plant_grade_performance_daily h
    join history_complete_dates d using (business_date)
    group by h.business_date,h.asset_name
  ),
  daily as (
    select coalesce(s.business_date,h.business_date) business_date,
      coalesce(s.asset_name,h.asset_name) asset_name,
      round(case when h.business_date is not null then h.day_stop else s.day_stop end,2) day_stop,
      round(case when h.business_date is not null then h.day_run else s.day_run end,2) day_run,
      round(case when h.business_date is not null then h.day_prod else s.day_prod end,2) day_prod,
      case when h.business_date is not null then null else s.target_tph end target_tph,
      case when h.business_date is not null then 'HISTORICAL ACTUAL - 24:00 LESS RUNNING HOURS' else s.adjustment_status end adjustment_status,
      (h.business_date is not null) is_history
    from daily_source s
    full join history_daily h using (business_date,asset_name)
  ),
  intervals0 as (
    select s.*,d.day_stop,d.day_run,d.day_prod,d.target_tph daily_target_tph,d.adjustment_status daily_status,d.is_history,
      sum(s.source_duration) over(partition by s.business_date,s.asset_name) total_source_duration,
      row_number() over(partition by s.business_date,s.asset_name order by s.stop_time nulls last,s.start_time nulls last,s.source_stop_number nulls last) rn,
      count(*) over(partition by s.business_date,s.asset_name) cnt
    from src s join daily d using(business_date,asset_name)
    where s.source_duration>0.0001
  ),
  intervals1 as (
    select i.*,
      case when is_history and total_source_duration>0 then
        case when rn<cnt then round(source_duration*day_stop/total_source_duration,2)
             else round(greatest(0,day_stop - coalesce(sum(round(source_duration*day_stop/total_source_duration,2)) over(
               partition by business_date,asset_name order by rn
               rows between unbounded preceding and 1 preceding),0)),2)
        end
      when rn<cnt then round(source_duration,2)
      else round(greatest(0,day_stop - coalesce(sum(round(source_duration,2)) over(
        partition by business_date,asset_name order by rn
        rows between unbounded preceding and 1 preceding),0)),2)
      end duration_hours
    from intervals0 i
  ),
  actual_rows as (
    select business_date,asset_name,rn stop_number,cnt stop_count,
      stop_time,start_time,duration_hours,
      coalesce(category,'Planned') category,
      coalesce(stoppage_classification,case when category='Planned' or category is null then 'Planned' else 'Unplanned' end) stoppage_classification,
      coalesce(reason,'No trucks for loading') reason,
      day_stop,day_run,day_prod,daily_target_tph target_tph,daily_status adjustment_status
    from intervals1
  ),
  placeholders as (
    select d.business_date,d.asset_name,1::bigint stop_number,1::bigint stop_count,
      null::text stop_time,null::text start_time,
      greatest(0,d.day_stop)::numeric duration_hours,
      case when d.is_history then 'Calculated' when d.day_stop>0 then 'Planned' else null end category,
      case when d.is_history then null when d.day_stop>0 then 'Planned' else null end stoppage_classification,
      case when d.is_history then 'Calculated: 24:00 less actual running hours' when d.day_stop>0 then 'No trucks for loading' else 'No stoppage recorded' end reason,
      d.day_stop,d.day_run,d.day_prod,d.target_tph,d.adjustment_status
    from daily d
    where not exists(select 1 from intervals0 i where i.business_date=d.business_date and i.asset_name=d.asset_name)
      and (d.day_run is not null or d.day_stop>0)
  ),
  combined as (
    select * from actual_rows
    union all
    select * from placeholders
  ),
  numbered as (
    select c.*,
      row_number() over(partition by business_date,asset_name order by stop_time nulls last,start_time nulls last,stop_number) rn,
      count(*) over(partition by business_date,asset_name) final_count
    from combined c
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'business_date',business_date,
    'asset_name',asset_name,
    'stop_number',case when stop_time is null and duration_hours=0 then null else rn end,
    'stop_count',final_count,
    'stop_time',stop_time,
    'start_time',start_time,
    'duration_hours',duration_hours,
    'category',category,
    'stoppage_classification',stoppage_classification,
    'reason',reason,
    'day_stoppage_hours',case when rn=1 then day_stop else 0 end,
    'day_running_hours',case when rn=1 then day_run else 0 end,
    'day_production_mt',case when rn=1 then day_prod else 0 end,
    'reason_hours_entered',null,
    'reason_balance_hours',case when rn=1 then 0 else null end,
    'target_tph',target_tph,
    'adjustment_status',adjustment_status
  ) order by business_date,asset_name,rn),'[]'::jsonb)
  into v_rows
  from numbered;

  return jsonb_build_object(
    'report_key','daily_stoppage',
    'date_from',v_from,
    'date_to',v_to,
    'rows',v_rows,
    'running_rows','[]'::jsonb
  );
end;
$function$;
revoke all on function public.get_packing_plant_daily_stoppage_report(date,date) from public;
grant execute on function public.get_packing_plant_daily_stoppage_report(date,date) to authenticated;
