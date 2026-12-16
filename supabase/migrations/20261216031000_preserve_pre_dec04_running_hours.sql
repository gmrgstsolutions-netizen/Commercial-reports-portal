-- Do not apply the dispatch/TPH runtime adjustment to historical days.
-- Historical records through 2026-12-03 retain the stored running intervals.
-- Dispatch/TPH adjustment starts on 2026-12-04 only.
do $patch$
declare
  v_definition text;
  v_old_required text := $old1$case
        when raw_day_run_min>0 and production_mt>0 then
          case when production_mt/(raw_day_run_min/60)<target_tph then production_mt/target_tph*60
               when production_mt/(raw_day_run_min/60)>
                 case packer_code when 'P1' then 102 when 'P2' then 102 when 'P3' then 140 when 'BULK' then 120 end
                 then production_mt/(case packer_code when 'P1' then 102 when 'P2' then 102 when 'P3' then 140 when 'BULK' then 120 end)*60
               else raw_day_run_min end
        else raw_day_run_min end as required_run_min,$old1$;
  v_new_required text := $new1$case
        when d.business_date < date '2026-12-04' then raw_day_run_min
        when raw_day_run_min>0 and production_mt>0 then
          case when production_mt/(raw_day_run_min/60)<target_tph then production_mt/target_tph*60
               when production_mt/(raw_day_run_min/60)>
                 case packer_code when 'P1' then 102 when 'P2' then 102 when 'P3' then 140 when 'BULK' then 120 end
                 then production_mt/(case packer_code when 'P1' then 102 when 'P2' then 102 when 'P3' then 140 when 'BULK' then 120 end)*60
               else raw_day_run_min end
        else raw_day_run_min end as required_run_min,$new1$;
  v_old_adjusted text := $old2$least(available_min,case
        when raw_day_run_min>0 and production_mt>0 then
          case when production_mt/(raw_day_run_min/60)<target_tph then production_mt/target_tph*60
               when production_mt/(raw_day_run_min/60)>
                 case packer_code when 'P1' then 102 when 'P2' then 102 when 'P3' then 140 when 'BULK' then 120 end
                 then production_mt/(case packer_code when 'P1' then 102 when 'P2' then 102 when 'P3' then 140 when 'BULK' then 120 end)*60
               else raw_day_run_min end
        else raw_day_run_min end) as adjusted_run_min,$old2$;
  v_new_adjusted text := $new2$case when d.business_date < date '2026-12-04' then raw_day_run_min
           else least(available_min,case
        when raw_day_run_min>0 and production_mt>0 then
          case when production_mt/(raw_day_run_min/60)<target_tph then production_mt/target_tph*60
               when production_mt/(raw_day_run_min/60)>
                 case packer_code when 'P1' then 102 when 'P2' then 102 when 'P3' then 140 when 'BULK' then 120 end
                 then production_mt/(case packer_code when 'P1' then 102 when 'P2' then 102 when 'P3' then 140 when 'BULK' then 120 end)*60
               else raw_day_run_min end
        else raw_day_run_min end) end as adjusted_run_min,$new2$;
  v_old_status text := $old3$case
        when raw_day_run_min=0 and dispatch_mt>0 then 'NO RUNNING-HOUR BASIS - CANNOT ALLOCATE'$old3$;
  v_new_status text := $new3$case
        when d.business_date < date '2026-12-04' then 'RECORDED RUNNING HOURS RETAINED'
        when raw_day_run_min=0 and dispatch_mt>0 then 'NO RUNNING-HOUR BASIS - CANNOT ALLOCATE'$new3$;
begin
  select pg_get_functiondef(
    'public.get_packing_plant_stoppage_report(date,date)'::regprocedure
  ) into v_definition;

  if position(v_new_required in v_definition)>0
     and position(v_new_adjusted in v_definition)>0
     and position(v_new_status in v_definition)>0 then
    return;
  end if;

  if position(v_old_required in v_definition)=0
     or position(v_old_adjusted in v_definition)=0
     or position(v_old_status in v_definition)=0 then
    raise exception 'Expected daily TPH adjustment logic not found; historical boundary patch aborted.';
  end if;

  v_definition := replace(v_definition,v_old_required,v_new_required);
  v_definition := replace(v_definition,v_old_adjusted,v_new_adjusted);
  v_definition := replace(v_definition,v_old_status,v_new_status);
  execute v_definition;
end
$patch$;
