-- Reconcile fresh Packing Plant production to dispatch using recorded running minutes
-- as allocation weights, not as production-capacity ceilings.
-- Historical grade-wise actuals through 03-Dec-2026 remain unchanged.
-- No data rows are modified by this migration.

do $migration$
declare
  v_stop text;
  v_start integer;
  v_end integer;
  v_new text;
  v_old_clean text := $old$
     and (d.auto_shift_code in ('A','B')
       or (d.auto_shift_code='C' and d.start_time::time=time '05:30'
           and d.end_time::time=time '06:00'))
$old$;
  v_old_json text := $oldjson
     and (
       (t.shift_code='D' and d.auto_shift_code in ('A','B','C'))
       or (t.shift_code in ('A','B','C') and d.auto_shift_code=t.shift_code)
     )
$new$;
begin
  v_stop := pg_get_functiondef('public.get_packing_plant_stoppage_report(date,date)'::regprocedure);

  -- Replace the old capacity-capped grade allocation with daily run-minute
  -- weighting. P1 receives OPC first; P3 receives PPC first then any remaining
  -- OPC; P2 receives remaining OPC then remaining PPC.
  v_start := strpos(v_stop, '  allocation_capacity as (');
  v_end := v_start + strpos(substr(v_stop, v_start), '  daily_production as (') - 1;
  if v_start = 0 or v_end <= v_start then
    raise exception 'Unexpected allocation CTE layout in get_packing_plant_stoppage_report; refusing partial update';
  end if;

  v_new := $cte$  allocation_capacity as (
    select dd.business_date,
      coalesce(dd.bagged_mt * coalesce(p1.raw_run_min,0) / nullif(pw.all_packer_run_min,0),0)::numeric as p1_capacity_mt,
      coalesce(dd.bagged_mt * coalesce(p2.raw_run_min,0) / nullif(pw.all_packer_run_min,0),0)::numeric as p2_capacity_mt,
      coalesce(dd.bagged_mt * coalesce(p3.raw_run_min,0) / nullif(pw.all_packer_run_min,0),0)::numeric as p3_capacity_mt,
      coalesce(dd.opc_bagged_mt,0)::numeric as opc_bagged_mt,
      coalesce(dd.ppc_bagged_mt,0)::numeric as ppc_bagged_mt
    from dispatch_day dd
    left join daily_run p1 on p1.business_date=dd.business_date and p1.packer_code='P1'
    left join daily_run p2 on p2.business_date=dd.business_date and p2.packer_code='P2'
    left join daily_run p3 on p3.business_date=dd.business_date and p3.packer_code='P3'
    left join packer_weights pw on pw.business_date=dd.business_date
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
$cte$;
  v_stop := left(v_stop, v_start - 1) || v_new || substr(v_stop, v_end);

  -- A cleaning row belongs to exactly its originating A/B/C shift. A full-day
  -- D record displays all originating shift cleanings for that business date.
  -- Do not hard-code Shift C to 05:30-06:00; use its stored actual interval.
  if position(v_old_clean in v_stop) = 0 then
    raise exception 'Expected hard-coded Shift C cleaning predicate not found; refusing partial update';
  end if;
  v_stop := replace(v_stop, v_old_clean, v_new_clean);

  -- Keep the originating business date for aggregation while exposing the
  -- actual calendar date for overnight Shift C cleaning (e.g. 11-Dec 05:30).
  if position(v_old_json in v_stop) = 0 then
    raise exception 'Expected report JSON date fields not found; refusing partial update';
  end if;
  v_stop := replace(v_stop, v_old_json, v_new_json);

  -- Keep the 24-hour limit explicit. If dispatch would require more than a
  -- full day at the permitted maximum TPH, flag it instead of silently
  -- presenting a compliant rate.
  v_start := strpos(v_stop, '  daily_adjustment as (');
  v_end := v_start + strpos(substr(v_stop, v_start), '  shift_targets as (') - 1;
  if v_start = 0 or v_end <= v_start then
    raise exception 'Unexpected daily_adjustment CTE layout; refusing partial update';
  end if;

  v_new := $cte$  daily_adjustment as (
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
      case
        when raw_day_run_min=0 and dispatch_mt>0 then 'NO RUNNING-HOUR BASIS - CANNOT ALLOCATE'
        when (
          case
            when raw_day_run_min>0 and production_mt>0 and production_mt/(raw_day_run_min/60)<target_tph
              then production_mt/target_tph*60
            when raw_day_run_min>0 and production_mt>0 and production_mt/(raw_day_run_min/60)>
              case packer_code when 'P1' then 102 when 'P2' then 102 when 'P3' then 140 when 'BULK' then 120 end
              then production_mt/(case packer_code when 'P1' then 102 when 'P2' then 102 when 'P3' then 140 when 'BULK' then 120 end)*60
            else raw_day_run_min
          end
        ) > available_min then 'INFEASIBLE - REQUIRED RUNNING TIME EXCEEDS 24-HOUR DAY'
        when raw_day_run_min>0 and production_mt>0 and production_mt/(raw_day_run_min/60)<target_tph then 'ADJUSTED UP TO MINIMUM TPH'
        when raw_day_run_min>0 and production_mt>0 and production_mt/(raw_day_run_min/60)>
          case packer_code when 'P1' then 102 when 'P2' then 102 when 'P3' then 140 when 'BULK' then 120 end then 'ADJUSTED DOWN TO MAXIMUM TPH'
        else 'RECORDED RUNNING HOURS RETAINED'
      end as adjustment_status
    from date_asset_capacity d
  ),
$cte$;
  v_stop := left(v_stop, v_start - 1) || v_new || substr(v_stop, v_end);

  if position('dd.bagged_mt * coalesce(p1.raw_run_min,0)' in v_stop) = 0
     or position('INFEASIBLE - REQUIRED RUNNING TIME EXCEEDS 24-HOUR DAY' in v_stop) = 0
     or position('t.shift_code=''D'' and d.auto_shift_code in (''A'',''B'',''C'')' in v_stop) = 0
     or position('d.start_time::time=time ''05:30''' in v_stop) > 0
     or position('calendar_date', v_stop) = 0 then
    raise exception 'Dispatch-weighted allocation / cleaning verification failed';
  end if;

  execute v_stop;
end
$migration$;
business_date',business_date,'asset_name',asset_name,$oldjson$;
  v_new_json text := $newjson
     and (
       (t.shift_code='D' and d.auto_shift_code in ('A','B','C'))
       or (t.shift_code in ('A','B','C') and d.auto_shift_code=t.shift_code)
     )
$new$;
begin
  v_stop := pg_get_functiondef('public.get_packing_plant_stoppage_report(date,date)'::regprocedure);

  -- Replace the old capacity-capped grade allocation with daily run-minute
  -- weighting. P1 receives OPC first; P3 receives PPC first then any remaining
  -- OPC; P2 receives remaining OPC then remaining PPC.
  v_start := strpos(v_stop, '  allocation_capacity as (');
  v_end := v_start + strpos(substr(v_stop, v_start), '  daily_production as (') - 1;
  if v_start = 0 or v_end <= v_start then
    raise exception 'Unexpected allocation CTE layout in get_packing_plant_stoppage_report; refusing partial update';
  end if;

  v_new := $cte$  allocation_capacity as (
    select dd.business_date,
      coalesce(dd.bagged_mt * coalesce(p1.raw_run_min,0) / nullif(pw.all_packer_run_min,0),0)::numeric as p1_capacity_mt,
      coalesce(dd.bagged_mt * coalesce(p2.raw_run_min,0) / nullif(pw.all_packer_run_min,0),0)::numeric as p2_capacity_mt,
      coalesce(dd.bagged_mt * coalesce(p3.raw_run_min,0) / nullif(pw.all_packer_run_min,0),0)::numeric as p3_capacity_mt,
      coalesce(dd.opc_bagged_mt,0)::numeric as opc_bagged_mt,
      coalesce(dd.ppc_bagged_mt,0)::numeric as ppc_bagged_mt
    from dispatch_day dd
    left join daily_run p1 on p1.business_date=dd.business_date and p1.packer_code='P1'
    left join daily_run p2 on p2.business_date=dd.business_date and p2.packer_code='P2'
    left join daily_run p3 on p3.business_date=dd.business_date and p3.packer_code='P3'
    left join packer_weights pw on pw.business_date=dd.business_date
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
$cte$;
  v_stop := left(v_stop, v_start - 1) || v_new || substr(v_stop, v_end);

  -- A cleaning row belongs to exactly its originating A/B/C shift. A full-day
  -- D record displays all originating shift cleanings for that business date.
  -- Do not hard-code Shift C to 05:30-06:00; use its stored actual interval.
  if position(v_old_clean in v_stop) = 0 then
    raise exception 'Expected hard-coded Shift C cleaning predicate not found; refusing partial update';
  end if;
  v_stop := replace(v_stop, v_old_clean, v_new_clean);

  -- Keep the 24-hour limit explicit. If dispatch would require more than a
  -- full day at the permitted maximum TPH, flag it instead of silently
  -- presenting a compliant rate.
  v_start := strpos(v_stop, '  daily_adjustment as (');
  v_end := v_start + strpos(substr(v_stop, v_start), '  shift_targets as (') - 1;
  if v_start = 0 or v_end <= v_start then
    raise exception 'Unexpected daily_adjustment CTE layout; refusing partial update';
  end if;

  v_new := $cte$  daily_adjustment as (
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
      case
        when raw_day_run_min=0 and dispatch_mt>0 then 'NO RUNNING-HOUR BASIS - CANNOT ALLOCATE'
        when (
          case
            when raw_day_run_min>0 and production_mt>0 and production_mt/(raw_day_run_min/60)<target_tph
              then production_mt/target_tph*60
            when raw_day_run_min>0 and production_mt>0 and production_mt/(raw_day_run_min/60)>
              case packer_code when 'P1' then 102 when 'P2' then 102 when 'P3' then 140 when 'BULK' then 120 end
              then production_mt/(case packer_code when 'P1' then 102 when 'P2' then 102 when 'P3' then 140 when 'BULK' then 120 end)*60
            else raw_day_run_min
          end
        ) > available_min then 'INFEASIBLE - REQUIRED RUNNING TIME EXCEEDS 24-HOUR DAY'
        when raw_day_run_min>0 and production_mt>0 and production_mt/(raw_day_run_min/60)<target_tph then 'ADJUSTED UP TO MINIMUM TPH'
        when raw_day_run_min>0 and production_mt>0 and production_mt/(raw_day_run_min/60)>
          case packer_code when 'P1' then 102 when 'P2' then 102 when 'P3' then 140 when 'BULK' then 120 end then 'ADJUSTED DOWN TO MAXIMUM TPH'
        else 'RECORDED RUNNING HOURS RETAINED'
      end as adjustment_status
    from date_asset_capacity d
  ),
$cte$;
  v_stop := left(v_stop, v_start - 1) || v_new || substr(v_stop, v_end);

  if position('dd.bagged_mt * coalesce(p1.raw_run_min,0)' in v_stop) = 0
     or position('INFEASIBLE - REQUIRED RUNNING TIME EXCEEDS 24-HOUR DAY' in v_stop) = 0
     or position('t.shift_code=''D'' and d.auto_shift_code in (''A'',''B'',''C'')' in v_stop) = 0
     or position('d.start_time::time=time ''05:30''' in v_stop) > 0 then
    raise exception 'Dispatch-weighted allocation / cleaning verification failed';
  end if;

  execute v_stop;
end
$migration$;
business_date',business_date,'calendar_date',case when reason_snapshot='Packer Cleaning' and clean_shift_code='C' then business_date+1 else business_date end,'asset_name',asset_name,$newjson$;
  v_new_clean text := $new$
     and (
       (t.shift_code='D' and d.auto_shift_code in ('A','B','C'))
       or (t.shift_code in ('A','B','C') and d.auto_shift_code=t.shift_code)
     )
$new$;
begin
  v_stop := pg_get_functiondef('public.get_packing_plant_stoppage_report(date,date)'::regprocedure);

  -- Replace the old capacity-capped grade allocation with daily run-minute
  -- weighting. P1 receives OPC first; P3 receives PPC first then any remaining
  -- OPC; P2 receives remaining OPC then remaining PPC.
  v_start := strpos(v_stop, '  allocation_capacity as (');
  v_end := v_start + strpos(substr(v_stop, v_start), '  daily_production as (') - 1;
  if v_start = 0 or v_end <= v_start then
    raise exception 'Unexpected allocation CTE layout in get_packing_plant_stoppage_report; refusing partial update';
  end if;

  v_new := $cte$  allocation_capacity as (
    select dd.business_date,
      coalesce(dd.bagged_mt * coalesce(p1.raw_run_min,0) / nullif(pw.all_packer_run_min,0),0)::numeric as p1_capacity_mt,
      coalesce(dd.bagged_mt * coalesce(p2.raw_run_min,0) / nullif(pw.all_packer_run_min,0),0)::numeric as p2_capacity_mt,
      coalesce(dd.bagged_mt * coalesce(p3.raw_run_min,0) / nullif(pw.all_packer_run_min,0),0)::numeric as p3_capacity_mt,
      coalesce(dd.opc_bagged_mt,0)::numeric as opc_bagged_mt,
      coalesce(dd.ppc_bagged_mt,0)::numeric as ppc_bagged_mt
    from dispatch_day dd
    left join daily_run p1 on p1.business_date=dd.business_date and p1.packer_code='P1'
    left join daily_run p2 on p2.business_date=dd.business_date and p2.packer_code='P2'
    left join daily_run p3 on p3.business_date=dd.business_date and p3.packer_code='P3'
    left join packer_weights pw on pw.business_date=dd.business_date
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
$cte$;
  v_stop := left(v_stop, v_start - 1) || v_new || substr(v_stop, v_end);

  -- A cleaning row belongs to exactly its originating A/B/C shift. A full-day
  -- D record displays all originating shift cleanings for that business date.
  -- Do not hard-code Shift C to 05:30-06:00; use its stored actual interval.
  if position(v_old_clean in v_stop) = 0 then
    raise exception 'Expected hard-coded Shift C cleaning predicate not found; refusing partial update';
  end if;
  v_stop := replace(v_stop, v_old_clean, v_new_clean);

  -- Keep the 24-hour limit explicit. If dispatch would require more than a
  -- full day at the permitted maximum TPH, flag it instead of silently
  -- presenting a compliant rate.
  v_start := strpos(v_stop, '  daily_adjustment as (');
  v_end := v_start + strpos(substr(v_stop, v_start), '  shift_targets as (') - 1;
  if v_start = 0 or v_end <= v_start then
    raise exception 'Unexpected daily_adjustment CTE layout; refusing partial update';
  end if;

  v_new := $cte$  daily_adjustment as (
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
      case
        when raw_day_run_min=0 and dispatch_mt>0 then 'NO RUNNING-HOUR BASIS - CANNOT ALLOCATE'
        when (
          case
            when raw_day_run_min>0 and production_mt>0 and production_mt/(raw_day_run_min/60)<target_tph
              then production_mt/target_tph*60
            when raw_day_run_min>0 and production_mt>0 and production_mt/(raw_day_run_min/60)>
              case packer_code when 'P1' then 102 when 'P2' then 102 when 'P3' then 140 when 'BULK' then 120 end
              then production_mt/(case packer_code when 'P1' then 102 when 'P2' then 102 when 'P3' then 140 when 'BULK' then 120 end)*60
            else raw_day_run_min
          end
        ) > available_min then 'INFEASIBLE - REQUIRED RUNNING TIME EXCEEDS 24-HOUR DAY'
        when raw_day_run_min>0 and production_mt>0 and production_mt/(raw_day_run_min/60)<target_tph then 'ADJUSTED UP TO MINIMUM TPH'
        when raw_day_run_min>0 and production_mt>0 and production_mt/(raw_day_run_min/60)>
          case packer_code when 'P1' then 102 when 'P2' then 102 when 'P3' then 140 when 'BULK' then 120 end then 'ADJUSTED DOWN TO MAXIMUM TPH'
        else 'RECORDED RUNNING HOURS RETAINED'
      end as adjustment_status
    from date_asset_capacity d
  ),
$cte$;
  v_stop := left(v_stop, v_start - 1) || v_new || substr(v_stop, v_end);

  if position('dd.bagged_mt * coalesce(p1.raw_run_min,0)' in v_stop) = 0
     or position('INFEASIBLE - REQUIRED RUNNING TIME EXCEEDS 24-HOUR DAY' in v_stop) = 0
     or position('t.shift_code=''D'' and d.auto_shift_code in (''A'',''B'',''C'')' in v_stop) = 0
     or position('d.start_time::time=time ''05:30''' in v_stop) > 0 then
    raise exception 'Dispatch-weighted allocation / cleaning verification failed';
  end if;

  execute v_stop;
end
$migration$;
