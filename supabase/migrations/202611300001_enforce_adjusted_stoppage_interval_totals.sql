-- Permanent source-of-truth rule for Packing Plant stoppage intervals.
-- Daily interval durations must sum exactly to the adjusted daily stoppage hours
-- returned by get_packing_plant_stoppage_report for each asset and business date.
-- The final interval absorbs centesimal rounding differences. Historical aggregate
-- days without interval detail receive one balancing placeholder interval.

create or replace function public.get_packing_plant_daily_stoppage_report(
  p_date_from date default null,
  p_date_to date default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'pg_catalog','public','private'
as $function$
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

  -- Use adjusted stoppage intervals as the single source of truth.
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
  daily as (
    select business_date,asset_name,
      round(sum(coalesce(day_stoppage_hours,0)) filter(where source_stop_number=1 or source_stop_number is null),2) day_stop,
      round(sum(coalesce(day_running_hours,0)) filter(where source_stop_number=1 or source_stop_number is null),2) day_run,
      round(sum(coalesce(day_production_mt,0)) filter(where source_stop_number=1 or source_stop_number is null),2) day_prod,
      max(target_tph) target_tph,
      string_agg(distinct adjustment_status,'; ') adjustment_status
    from src
    group by business_date,asset_name
  ),
  intervals0 as (
    select s.*,d.day_stop,d.day_run,d.day_prod,d.target_tph daily_target_tph,d.adjustment_status daily_status,
      row_number() over(partition by s.business_date,s.asset_name order by s.stop_time nulls last,s.start_time nulls last,s.source_stop_number nulls last) rn,
      count(*) over(partition by s.business_date,s.asset_name) cnt
    from src s join daily d using(business_date,asset_name)
    where s.source_duration>0.0001
  ),
  intervals1 as (
    select i.*,
      case when rn<cnt then round(source_duration,2)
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
      case when d.day_stop>0 then 'Planned' else null end category,
      case when d.day_stop>0 then 'Planned' else null end stoppage_classification,
      case when d.day_stop>0 then 'No trucks for loading' else 'No stoppage recorded' end reason,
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
