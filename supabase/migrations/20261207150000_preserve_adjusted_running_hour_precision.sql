-- Preserve full-precision adjusted running minutes for TPH calculation;
-- visible hours continue to be rounded to 2 decimal places.
do $migration$
declare v_stop text; v_perf text; v_old text; v_new text;
begin
  v_stop:=pg_get_functiondef('public.get_packing_plant_stoppage_report(date,date)'::regprocedure);
  if position('day_running_minutes' in v_stop)=0 then
    v_old:=$old$'day_running_hours',case when stop_number=1 or stop_number is null then round(shift_running_hours,2) else 0 end,$old$;
    v_new:=$new$'day_running_hours',case when stop_number=1 or stop_number is null then round(shift_running_hours,2) else 0 end,
    'day_running_minutes',case when stop_number=1 or stop_number is null then adjusted_shift_run_min else 0 end,$new$;
    if position(v_old in v_stop)=0 then raise exception 'Missing day_running_hours output'; end if;
    v_stop:=replace(v_stop,v_old,v_new); execute v_stop;
  end if;
  v_perf:=pg_get_functiondef('public.get_packing_plant_performance_report(date,date)'::regprocedure);
  v_old:=$old$sum(coalesce((x->>'day_running_hours')::numeric,0)) running_hours,$old$;
  v_new:=$new$sum(coalesce((x->>'day_running_minutes')::numeric/60,(x->>'day_running_hours')::numeric,0)) running_hours,$new$;
  if position(v_old in v_perf)>0 then v_perf:=replace(v_perf,v_old,v_new); execute v_perf; end if;
end
$migration$;