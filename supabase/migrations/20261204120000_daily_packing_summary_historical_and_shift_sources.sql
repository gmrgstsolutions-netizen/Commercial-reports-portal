-- Daily Packing Summary must read historical grade-wise actuals, then
-- switch to the shift-based calculation for new entries from 24-Nov-2026.
do $migration$
declare
  v_def text;
  v_start integer;
  v_end integer;
  v_block text;
begin
  v_def := pg_get_functiondef('public.get_packing_plant_integrated_report(text,date,date)'::regprocedure);

  if position('packing_plant_grade_performance_daily' in v_def) = 0 then
    v_start := strpos(v_def, '  elsif p_report_key = ''daily_summary'' then');
    v_end := strpos(v_def, '  elsif p_report_key = ''production_dispatch'' then');
    if v_start = 0 or v_end = 0 or v_end <= v_start then
      raise exception 'Could not safely locate Daily Packing Summary branch; no function changes made';
    end if;

    v_block := $branch$
  elsif p_report_key = 'daily_summary' then
    with historical_asset_day as (
      select business_date, asset_name,
        sum(production_mt)::numeric as production_mt,
        sum(running_hours)::numeric as running_hours
      from public.packing_plant_grade_performance_daily
      where business_date between v_from and least(v_to, date '2026-11-23')
      group by business_date, asset_name
    ),
    historical as (
      select business_date,
        round(sum(production_mt),2) as production_mt,
        count(*) filter(where asset_name <> 'Bulk Loading' and running_hours > 0) as active_packers,
        round(sum(running_hours),2) as running_hours,
        round(sum(greatest(0,24-running_hours)),2) as stoppage_hours
      from historical_asset_day
      group by business_date
    ),
    shift_payload as (
      select case
        when v_to >= date '2026-11-24'
          then public.get_packing_plant_stoppage_report(greatest(v_from,date '2026-11-24'),v_to)->'rows'
        else '[]'::jsonb
      end as rows
    ),
    shift_rows as (
      select x as row_data
      from shift_payload p
      cross join lateral jsonb_array_elements(coalesce(p.rows,'[]'::jsonb)) x
      where coalesce(x->>'stop_number','') in ('1','')
    ),
    shift_daily as (
      select (row_data->>'business_date')::date as business_date,
        round(sum(coalesce((row_data->>'day_production_mt')::numeric,0)),2) as production_mt,
        count(*) filter(where row_data->>'asset_name' <> 'Bulk Loading'
          and coalesce((row_data->>'day_running_hours')::numeric,0)>0) as active_packers,
        round(sum(coalesce((row_data->>'day_running_hours')::numeric,0)),2) as running_hours,
        round(sum(coalesce((row_data->>'day_stoppage_hours')::numeric,0)),2) as stoppage_hours
      from shift_rows
      group by 1
    ),
    daily as (
      select * from historical
      union all
      select * from shift_daily
    ),
    truck as (
      select business_date,sum(quantity_mt) as truck_loading_mt
      from public.pp_truck_loading
      where business_date between v_from and v_to
      group by business_date
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'business_date',d.business_date,
      'production_mt',d.production_mt,
      'active_packers',d.active_packers,
      'running_hours',d.running_hours,
      'stoppage_hours',d.stoppage_hours,
      'truck_loading_mt',coalesce(tr.truck_loading_mt,0)
    ) order by d.business_date),'[]'::jsonb)
    into v_rows
    from daily d left join truck tr using(business_date);
$branch$;

    v_def := substr(v_def,1,v_start-1) || v_block || substr(v_def,v_end);
  end if;

  v_def := replace(v_def,
    'if v_to - v_from > 1096 then raise exception ''Date range cannot exceed 3 years''; end if;',
    'if v_to - v_from > (case when p_report_key = ''daily_summary'' then 2000 else 1096 end) then raise exception ''Date range exceeds the configured report limit''; end if;');

  execute v_def;

  if position('packing_plant_grade_performance_daily' in pg_get_functiondef('public.get_packing_plant_integrated_report(text,date,date)'::regprocedure)) = 0 then
    raise exception 'Daily Packing Summary historical source verification failed';
  end if;
end
$migration$;
