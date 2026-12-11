-- Reconcile fresh Packing Plant production to dispatch using recorded running minutes
-- as allocation weights, not as production-capacity ceilings.
-- Historical grade-wise actuals through 03-Dec-2026 remain unchanged.
-- No source data rows are modified by this migration.

do $migration$
declare
  v_stop text;
  v_cleaner text;
  v_old_stop_join text := '    from targets t join public.pp_stoppages st on st.shift_id=t.shift_id and st.packer_code=t.packer_code';
  v_new_stop_join text := $stopjoin$
    from targets t
    join (
      select distinct on (shift_id,packer_code,start_minute,end_minute,category,reason_snapshot,stoppage_classification) *
      from public.pp_stoppages
      order by shift_id,packer_code,start_minute,end_minute,category,reason_snapshot,stoppage_classification,created_at,id
    ) st on st.shift_id=t.shift_id and st.packer_code=t.packer_code
$stopjoin$;
  v_old_archive text := $archive$
          v_original_rows := array_append(
            v_original_rows,
            jsonb_set(to_jsonb(v_stoppage), '{auto_clean_segment_end}', to_jsonb(v_segment_end), true)
          );
          v_source_ids := array_append(v_source_ids, v_stoppage.id);
$archive$;
  v_new_archive text := $archive_new$
          select coalesce(array_agg(
            jsonb_set(to_jsonb(st), '{auto_clean_segment_end}', to_jsonb(v_segment_end), true)
            order by st.created_at,st.id
          ), array[]::jsonb[])
            into v_original_rows
            from public.pp_shifts s
            join public.pp_stoppages st on st.shift_id=s.id
           where s.business_date=v_day
             and s.shift_code='D'
             and st.packer_code=v_packer
             and st.start_minute=v_segment_start
             and st.end_minute=v_stoppage.end_minute
             and lower(st.reason_snapshot) like '%no trucks for loading%';
          v_source_ids := v_source_ids || array(
            select st.id
              from public.pp_shifts s
              join public.pp_stoppages st on st.shift_id=s.id
             where s.business_date=v_day
               and s.shift_code='D'
               and st.packer_code=v_packer
               and st.start_minute=v_segment_start
               and st.end_minute=v_stoppage.end_minute
               and lower(st.reason_snapshot) like '%no trucks for loading%'
          );
$archive_new$;
  v_old_tail_condition text := 'if v_stoppage.end_minute > v_segment_end then';
  v_new_tail_condition text := 'if v_idx = 1 and v_stoppage.end_minute > v_segment_end then';
  v_start integer;
  v_end integer;
  v_new text;
  v_old_clean text := $old$
     and (d.auto_shift_code in ('A','B')
       or (d.auto_shift_code='C' and d.start_time::time=time '05:30'
           and d.end_time::time=time '06:00'))
$old$;
  v_new_clean text := $new$
     and (
       (t.shift_code='D' and d.auto_shift_code in ('A','B','C'))
       or (t.shift_code in ('A','B','C') and d.auto_shift_code=t.shift_code)
     )
$new$;
  v_old_json text := $oldjson$'business_date',business_date,'asset_name',asset_name,$oldjson$;
  v_new_json text := $newjson$'business_date',business_date,'calendar_date',case when reason_snapshot='Packer Cleaning' and clean_shift_code='C' then business_date+1 else business_date end,'asset_name',asset_name,$newjson$;
  v_old_tph text := $oldtph$case when adjusted_shift_run_min>0 then round(shift_production_mt/(adjusted_shift_run_min/60),2) else target_tph end$oldtph$;
  v_new_tph text := $newtph$case when adjustment_status like 'INFEASIBLE%' then null when adjusted_shift_run_min>0 then round(shift_production_mt/(adjusted_shift_run_min/60),2) else target_tph end$newtph$;
begin
  v_stop := pg_get_functiondef('public.get_packing_plant_stoppage_report(date,date)'::regprocedure);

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

  if position(v_old_clean in v_stop) = 0 then
    raise exception 'Expected hard-coded Shift C cleaning predicate not found; refusing partial update';
  end if;
  v_stop := replace(v_stop, v_old_clean, v_new_clean);

  if position(v_old_json in v_stop) = 0 then
    raise exception 'Expected report JSON date fields not found; refusing partial update';
  end if;
  v_stop := replace(v_stop, v_old_json, v_new_json);

  -- Repeated identical No-trucks rows must not be treated as independent
  -- blockers for a cleaning interval. Keep all source rows in storage, but
  -- exclude every matching duplicate from the overlap guard and collapse
  -- identical stoppage rows in the report projection.
  if position(v_old_stop_join in v_stop) = 0 then
    raise exception 'Expected stoppage source join not found; refusing partial update';
  end if;
  v_stop := replace(v_stop, v_old_stop_join, v_new_stop_join);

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
     or position('calendar_date' in v_stop) = 0 then
    raise exception 'Dispatch-weighted allocation / cleaning verification failed';
  end if;

  execute v_stop;

  v_cleaner := pg_get_functiondef('private.sync_auto_packer_cleaning_for_date(date)'::regprocedure);
  if position(v_old_archive in v_cleaner) = 0 or position(v_old_tail_condition in v_cleaner) = 0 then
    raise exception 'Expected cleaning source archive / tail insertion block not found; refusing partial update';
  end if;
  v_cleaner := replace(v_cleaner, v_old_archive, v_new_archive);
  v_cleaner := replace(v_cleaner, v_old_tail_condition, v_new_tail_condition);
  execute v_cleaner;

  -- Recompute cleaning once per SQL statement, not once per affected row.
  -- This prevents a multi-row shift save/delete from repeatedly restoring
  -- archived residuals while the same replacement statement is still running.
  execute 'drop trigger if exists pp_stoppages_auto_packer_cleaning on public.pp_stoppages';

  execute $ddl$
    create or replace function private.sync_auto_packer_cleaning_from_stoppage_statement()
    returns trigger
    language plpgsql
    security definer
    set search_path to 'pg_catalog','public','private'
    as $function$
    declare
      v_date record;
    begin
      if current_setting('app.auto_packer_cleaning_internal', true) = 'on' then
        return null;
      end if;

      if tg_op in ('UPDATE','DELETE') then
        for v_date in execute
          'select distinct s.business_date
             from old_rows r
             join public.pp_shifts s on s.id=r.shift_id
            where s.business_date is not null'
        loop
          perform private.run_auto_packer_cleaning_sync(v_date.business_date);
        end loop;
      end if;

      if tg_op in ('INSERT','UPDATE') then
        for v_date in execute
          'select distinct s.business_date
             from new_rows r
             join public.pp_shifts s on s.id=r.shift_id
            where s.business_date is not null'
        loop
          perform private.run_auto_packer_cleaning_sync(v_date.business_date);
        end loop;
      end if;

      return null;
    end;
    $function$;
  $ddl$;

  execute $ddl$
    create trigger pp_stoppages_auto_cleaning_insert
    after insert on public.pp_stoppages
    referencing new table as new_rows
    for each statement
    execute function private.sync_auto_packer_cleaning_from_stoppage_statement();
  $ddl$;

  execute $ddl$
    create trigger pp_stoppages_auto_cleaning_update
    after update on public.pp_stoppages
    referencing old table as old_rows new table as new_rows
    for each statement
    execute function private.sync_auto_packer_cleaning_from_stoppage_statement();
  $ddl$;

  execute $ddl$
    create trigger pp_stoppages_auto_cleaning_delete
    after delete on public.pp_stoppages
    referencing old table as old_rows
    for each statement
    execute function private.sync_auto_packer_cleaning_from_stoppage_statement();
  $ddl$;


  execute $ddl$
    create or replace function public.replace_packing_plant_shift_stoppages(
      p_shift_id uuid,
      p_stoppages jsonb
    )
    returns void
    language plpgsql
    security definer
    set search_path to 'pg_catalog','public','private','auth'
    as $function$
    declare
      v_business_date date;
      v_previous_guard text;
    begin
      if not private.is_active_user() then
        raise exception 'Active portal account required';
      end if;
      if not exists (
        select 1 from public.profiles
        where id=auth.uid() and role in ('admin','uploader')
      ) then
        raise exception 'Uploader or administrator access required';
      end if;
      if jsonb_typeof(coalesce(p_stoppages,'[]'::jsonb)) <> 'array' then
        raise exception 'Stoppage rows must be supplied as a JSON array';
      end if;

      select business_date into v_business_date
        from public.pp_shifts
       where id=p_shift_id;
      if v_business_date is null then
        raise exception 'Packing Plant shift record not found';
      end if;

      if exists (
        select 1
          from jsonb_to_recordset(coalesce(p_stoppages,'[]'::jsonb)) as x(
            packer_code text,start_minute integer,end_minute integer,
            category text,reason_id uuid,reason_snapshot text,stoppage_classification text
          )
         where packer_code not in ('P1','P2','P3','BULK')
            or start_minute is null or end_minute is null
            or start_minute < 0 or end_minute > 1440 or end_minute <= start_minute
      ) then
        raise exception 'Invalid stoppage interval supplied';
      end if;

      v_previous_guard := coalesce(current_setting('app.auto_packer_cleaning_internal', true),'off');
      perform set_config('app.auto_packer_cleaning_internal','on',true);

      delete from public.pp_stoppages where shift_id=p_shift_id;

      insert into public.pp_stoppages (
        shift_id,packer_code,start_minute,end_minute,category,reason_id,
        reason_snapshot,stoppage_classification
      )
      select p_shift_id,x.packer_code,x.start_minute::smallint,x.end_minute::smallint,
        coalesce(x.category,'Planned'),x.reason_id,
        coalesce(nullif(btrim(x.reason_snapshot),''),'No trucks for loading'),
        coalesce(x.stoppage_classification,'Planned')
      from jsonb_to_recordset(coalesce(p_stoppages,'[]'::jsonb)) as x(
        packer_code text,start_minute integer,end_minute integer,
        category text,reason_id uuid,reason_snapshot text,stoppage_classification text
      );

      perform set_config('app.auto_packer_cleaning_internal',v_previous_guard,true);
      perform private.run_auto_packer_cleaning_sync(v_business_date);
    end;
    $function$;
  $ddl$;

  execute 'revoke all on function public.replace_packing_plant_shift_stoppages(uuid,jsonb) from public';
  execute 'grant execute on function public.replace_packing_plant_shift_stoppages(uuid,jsonb) to authenticated';

  -- Rebuild the affected 10-Dec-2026 shift cleanings after the new generator
  -- is installed. The operation archives the exact original No-trucks rows
  -- before replacing their cleaning windows and is transactionally reversible.
  perform private.run_auto_packer_cleaning_sync(date '2026-12-10');
end
$migration$;
business_date',business_date,'calendar_date',case when reason_snapshot='Packer Cleaning' and clean_shift_code='C' then business_date+1 else business_date end,'asset_name',asset_name,$newjson$;
  v_old_tph text := $oldtph$case when adjusted_shift_run_min>0 then round(shift_production_mt/(adjusted_shift_run_min/60),2) else target_tph end$oldtph$;
  v_new_tph text := $newtph$case when adjustment_status like 'INFEASIBLE%' then null when adjusted_shift_run_min>0 then round(shift_production_mt/(adjusted_shift_run_min/60),2) else target_tph end$newtph$;
begin
  v_stop := pg_get_functiondef('public.get_packing_plant_stoppage_report(date,date)'::regprocedure);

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

  if position(v_old_clean in v_stop) = 0 then
    raise exception 'Expected hard-coded Shift C cleaning predicate not found; refusing partial update';
  end if;
  v_stop := replace(v_stop, v_old_clean, v_new_clean);

  if position(v_old_json in v_stop) = 0 then
    raise exception 'Expected report JSON date fields not found; refusing partial update';
  end if;
  v_stop := replace(v_stop, v_old_json, v_new_json);

  -- Repeated identical No-trucks rows must not be treated as independent
  -- blockers for a cleaning interval. Keep all source rows in storage, but
  -- exclude every matching duplicate from the overlap guard and collapse
  -- identical stoppage rows in the report projection.
  if position(v_old_stop_join in v_stop) = 0 then
    raise exception 'Expected stoppage source join not found; refusing partial update';
  end if;
  v_stop := replace(v_stop, v_old_stop_join, v_new_stop_join);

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
     or position('calendar_date' in v_stop) = 0 then
    raise exception 'Dispatch-weighted allocation / cleaning verification failed';
  end if;

  execute v_stop;

  v_cleaner := pg_get_functiondef('private.sync_auto_packer_cleaning_for_date(date)'::regprocedure);
  if position(v_old_archive in v_cleaner) = 0 or position(v_old_tail_condition in v_cleaner) = 0 then
    raise exception 'Expected cleaning source archive / tail insertion block not found; refusing partial update';
  end if;
  v_cleaner := replace(v_cleaner, v_old_archive, v_new_archive);
  v_cleaner := replace(v_cleaner, v_old_tail_condition, v_new_tail_condition);
  execute v_cleaner;

  -- Recompute cleaning once per SQL statement, not once per affected row.
  -- This prevents a multi-row shift save/delete from repeatedly restoring
  -- archived residuals while the same replacement statement is still running.
  execute 'drop trigger if exists pp_stoppages_auto_packer_cleaning on public.pp_stoppages';

  execute $ddl$
    create or replace function private.sync_auto_packer_cleaning_from_stoppage_statement()
    returns trigger
    language plpgsql
    security definer
    set search_path to 'pg_catalog','public','private'
    as $function$
    declare
      v_date record;
    begin
      if current_setting('app.auto_packer_cleaning_internal', true) = 'on' then
        return null;
      end if;

      if tg_op in ('UPDATE','DELETE') then
        for v_date in execute
          'select distinct s.business_date
             from old_rows r
             join public.pp_shifts s on s.id=r.shift_id
            where s.business_date is not null'
        loop
          perform private.run_auto_packer_cleaning_sync(v_date.business_date);
        end loop;
      end if;

      if tg_op in ('INSERT','UPDATE') then
        for v_date in execute
          'select distinct s.business_date
             from new_rows r
             join public.pp_shifts s on s.id=r.shift_id
            where s.business_date is not null'
        loop
          perform private.run_auto_packer_cleaning_sync(v_date.business_date);
        end loop;
      end if;

      return null;
    end;
    $function$;
  $ddl$;

  execute $ddl$
    create trigger pp_stoppages_auto_cleaning_insert
    after insert on public.pp_stoppages
    referencing new table as new_rows
    for each statement
    execute function private.sync_auto_packer_cleaning_from_stoppage_statement();
  $ddl$;

  execute $ddl$
    create trigger pp_stoppages_auto_cleaning_update
    after update on public.pp_stoppages
    referencing old table as old_rows new table as new_rows
    for each statement
    execute function private.sync_auto_packer_cleaning_from_stoppage_statement();
  $ddl$;

  execute $ddl$
    create trigger pp_stoppages_auto_cleaning_delete
    after delete on public.pp_stoppages
    referencing old table as old_rows
    for each statement
    execute function private.sync_auto_packer_cleaning_from_stoppage_statement();
  $ddl$;


  execute $ddl$
    create or replace function public.replace_packing_plant_shift_stoppages(
      p_shift_id uuid,
      p_stoppages jsonb
    )
    returns void
    language plpgsql
    security definer
    set search_path to 'pg_catalog','public','private','auth'
    as $function$
    declare
      v_business_date date;
      v_previous_guard text;
    begin
      if not private.is_active_user() then
        raise exception 'Active portal account required';
      end if;
      if not exists (
        select 1 from public.profiles
        where id=auth.uid() and role in ('admin','uploader')
      ) then
        raise exception 'Uploader or administrator access required';
      end if;
      if jsonb_typeof(coalesce(p_stoppages,'[]'::jsonb)) <> 'array' then
        raise exception 'Stoppage rows must be supplied as a JSON array';
      end if;

      select business_date into v_business_date
        from public.pp_shifts
       where id=p_shift_id;
      if v_business_date is null then
        raise exception 'Packing Plant shift record not found';
      end if;

      if exists (
        select 1
          from jsonb_to_recordset(coalesce(p_stoppages,'[]'::jsonb)) as x(
            packer_code text,start_minute integer,end_minute integer,
            category text,reason_id uuid,reason_snapshot text,stoppage_classification text
          )
         where packer_code not in ('P1','P2','P3','BULK')
            or start_minute is null or end_minute is null
            or start_minute < 0 or end_minute > 1440 or end_minute <= start_minute
      ) then
        raise exception 'Invalid stoppage interval supplied';
      end if;

      v_previous_guard := coalesce(current_setting('app.auto_packer_cleaning_internal', true),'off');
      perform set_config('app.auto_packer_cleaning_internal','on',true);

      delete from public.pp_stoppages where shift_id=p_shift_id;

      insert into public.pp_stoppages (
        shift_id,packer_code,start_minute,end_minute,category,reason_id,
        reason_snapshot,stoppage_classification
      )
      select p_shift_id,x.packer_code,x.start_minute::smallint,x.end_minute::smallint,
        coalesce(x.category,'Planned'),x.reason_id,
        coalesce(nullif(btrim(x.reason_snapshot),''),'No trucks for loading'),
        coalesce(x.stoppage_classification,'Planned')
      from jsonb_to_recordset(coalesce(p_stoppages,'[]'::jsonb)) as x(
        packer_code text,start_minute integer,end_minute integer,
        category text,reason_id uuid,reason_snapshot text,stoppage_classification text
      );

      perform set_config('app.auto_packer_cleaning_internal',v_previous_guard,true);
      perform private.run_auto_packer_cleaning_sync(v_business_date);
    end;
    $function$;
  $ddl$;

  execute 'revoke all on function public.replace_packing_plant_shift_stoppages(uuid,jsonb) from public';
  execute 'grant execute on function public.replace_packing_plant_shift_stoppages(uuid,jsonb) to authenticated';

  -- Rebuild the affected 10-Dec-2026 shift cleanings after the new generator
  -- is installed. The operation archives the exact original No-trucks rows
  -- before replacing their cleaning windows and is transactionally reversible.
  perform private.run_auto_packer_cleaning_sync(date '2026-12-10');
end
$migration$;
