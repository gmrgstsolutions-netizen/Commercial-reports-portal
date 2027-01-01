create or replace function private.sync_auto_packer_cleaning_for_date(p_shift_date date)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
declare
  v_shift_id uuid;
  v_shift_creator uuid;
  v_packer text;
  v_asset text;
  v_shift_code text;
  v_shift_start integer;
  v_shift_end integer;
  v_candidate integer;
  v_original_candidate integer;
  v_try integer;
  v_found_slot boolean;
  v_cursor integer;
  v_remaining integer;
  v_day date;
  v_day_offset integer;
  v_segment_start integer;
  v_segment_end integer;
  v_segment_minutes integer;
  v_start_date date;
  v_start_minute integer;
  v_start_time time;
  v_end_time time;
  v_start_creator uuid;
  v_overlap boolean;
  v_stoppage record;
  v_original_rows jsonb[];
  v_source_ids uuid[];
  v_idx integer;
begin
  if p_shift_date is null or p_shift_date < date '2026-11-24' then
    return;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('auto-packer-cleaning:' || p_shift_date::text, 0));

  -- Remove generated residuals and restore the original No-trucks rows.
  delete from public.pp_stoppages
   where auto_generated = true
     and auto_shift_date = p_shift_date;

  for v_stoppage in
    select original_row
      from public.pp_auto_packer_cleaning_adjustments
     where auto_shift_date = p_shift_date
     order by created_at
  loop
    insert into public.pp_stoppages
    select (jsonb_populate_record(null::public.pp_stoppages, v_stoppage.original_row)).*
    on conflict (id) do nothing;
  end loop;

  delete from public.pp_auto_packer_cleaning_adjustments
   where auto_shift_date = p_shift_date;

  delete from public.pp_daily_stoppage_reasons
   where auto_generated = true
     and auto_shift_date = p_shift_date;

  select s.id, s.created_by
    into v_shift_id, v_shift_creator
    from public.pp_shifts s
   where s.business_date = p_shift_date
     and s.shift_code = 'D'
   order by s.created_at desc
   limit 1;

  if v_shift_id is null then
    return;
  end if;

  for v_packer in select unnest(array['P1','P2','P3']::text[])
  loop
    v_asset := case v_packer when 'P1' then 'Packer 1' when 'P2' then 'Packer 2' else 'Packer 3' end;

    for v_shift_code, v_shift_start, v_shift_end in
      select x.shift_code, x.shift_start, x.shift_end
        from (values ('A'::text,360,840),('B'::text,840,1320),('C'::text,1320,1800)) x(shift_code,shift_start,shift_end)
    loop
      select max(((s.business_date - p_shift_date) * 1440) + ri.end_minute)
        into v_candidate
        from public.pp_shifts s
        join public.pp_running_intervals ri on ri.shift_id = s.id
       where s.shift_code = 'D'
         and s.business_date between p_shift_date and p_shift_date + 1
         and ri.packer_code = v_packer
         and (((s.business_date - p_shift_date) * 1440) + ri.start_minute) < v_shift_end
         and (((s.business_date - p_shift_date) * 1440) + ri.end_minute) > v_shift_start
         and (((s.business_date - p_shift_date) * 1440) + ri.end_minute) <= v_shift_end;

      if v_candidate is null then
        continue;
      end if;

      -- Keep the original end-of-running time as the preferred cleaning start.
      -- If that 30-minute window conflicts with an actual stoppage or running
      -- interval, search backwards minute-by-minute for the nearest free slot.
      v_original_candidate := v_candidate;
      v_found_slot := false;
      for v_try in reverse v_original_candidate..v_shift_start loop
        -- The proposed cleaning window must not overlap a running interval.
        if exists (
          select 1
            from public.pp_shifts s
            join public.pp_running_intervals ri on ri.shift_id = s.id
           where s.shift_code = 'D'
             and s.business_date between p_shift_date and p_shift_date + 1
             and ri.packer_code = v_packer
             and (((s.business_date - p_shift_date) * 1440) + ri.start_minute) < (v_try + 30)
             and (((s.business_date - p_shift_date) * 1440) + ri.end_minute) > v_try
        ) then
          continue;
        end if;

        -- Operator-entered timed daily stoppages are authoritative and block
        -- automatic cleaning. Generated cleaning rows are ignored.
        if exists (
          select 1
            from public.pp_daily_stoppage_reasons d
           where d.asset_name = v_asset
             and coalesce(d.auto_generated, false) = false
             and d.start_time is not null and d.end_time is not null
             and d.business_date between p_shift_date - 1 and p_shift_date + 1
             and (d.business_date::timestamp + d.start_time)
                   < (p_shift_date::timestamp + make_interval(mins => v_try + 30))
             and ((d.business_date::timestamp + d.end_time)
                   + case when d.end_time <= d.start_time then interval '1 day' else interval '0' end)
                   > (p_shift_date::timestamp + make_interval(mins => v_try))
        ) then
          continue;
        end if;

        -- Existing shift stoppages also block the slot, except a No-trucks
        -- segment beginning exactly at the candidate, which this routine can
        -- split and replace with the automatic cleaning interval.
        if exists (
          select 1
            from public.pp_shifts s
            join public.pp_stoppages st on st.shift_id = s.id
           where s.shift_code = 'D'
             and s.business_date between p_shift_date and p_shift_date + 1
             and st.packer_code = v_packer
             and (((s.business_date - p_shift_date) * 1440) + st.start_minute) < (v_try + 30)
             and (((s.business_date - p_shift_date) * 1440) + st.end_minute) > v_try
             and not (
               lower(trim(coalesce(st.reason_snapshot, ''))) = 'packer cleaning'
               or (
                 lower(coalesce(st.reason_snapshot, '')) like '%no trucks for loading%'
                 and (((s.business_date - p_shift_date) * 1440) + st.start_minute) = v_try
               )
             )
        ) then
          continue;
        end if;

        v_candidate := v_try;
        v_found_slot := true;
        exit;
      end loop;

      if not v_found_slot then
        continue;
      end if;

      -- A run continuing beyond a shift boundary belongs to the next shift;
      -- do not place cleaning at the boundary while the packer is still running.
      if exists (
        select 1
          from public.pp_shifts s
          join public.pp_running_intervals ri on ri.shift_id = s.id
         where s.shift_code = 'D'
           and s.business_date between p_shift_date and p_shift_date + 1
           and ri.packer_code = v_packer
           and (((s.business_date - p_shift_date) * 1440) + ri.start_minute) < v_shift_end
           and (((s.business_date - p_shift_date) * 1440) + ri.end_minute) > v_shift_end
      ) then
        continue;
      end if;

      v_start_date := p_shift_date + (v_candidate / 1440);
      v_start_minute := v_candidate % 1440;
      v_start_time := time '00:00' + (v_start_minute * interval '1 minute');
      v_end_time := time '00:00' + (((v_start_minute + 30) % 1440) * interval '1 minute');

      select s.created_by
        into v_start_creator
        from public.pp_shifts s
       where s.business_date = v_start_date
         and s.shift_code = 'D'
       order by s.created_at desc
       limit 1;
      v_start_creator := coalesce(v_start_creator, v_shift_creator);

      -- No automatic cleaning may overlap any running interval.
      select exists (
        select 1
          from public.pp_shifts s
          join public.pp_running_intervals ri on ri.shift_id = s.id
         where s.shift_code = 'D'
           and s.business_date between v_start_date and v_start_date + 1
           and ri.packer_code = v_packer
           and (((s.business_date - v_start_date) * 1440) + ri.start_minute) < (v_start_minute + 30)
           and (((s.business_date - v_start_date) * 1440) + ri.end_minute) > v_start_minute
      ) into v_overlap;
      if v_overlap then
        continue;
      end if;

      -- Avoid overlapping manually entered daily reasons.
      select exists (
        select 1
          from public.pp_daily_stoppage_reasons d
         where d.asset_name = v_asset
           and d.auto_generated = false
           and d.business_date between v_start_date and v_start_date + 1
           and (
             (d.start_time is not null and d.end_time is not null
              and (((d.business_date - v_start_date) * 1440)
                   + extract(epoch from d.start_time) / 60) < (v_start_minute + 30)
              and (((d.business_date - v_start_date) * 1440)
                   + extract(epoch from d.end_time) / 60
                   + case when d.end_time <= d.start_time then 1440 else 0 end) > v_start_minute)
             or (d.start_time is null and d.end_time is null
                 and lower(trim(d.reason)) = 'packer cleaning')
           )
      ) into v_overlap;
      if v_overlap then
        continue;
      end if;

      -- Find the residual "No trucks for loading" segment(s) beginning exactly
      -- at the cleaning point. Shift C may require a second segment after midnight.
      v_cursor := v_candidate;
      v_remaining := 30;
      v_original_rows := array[]::jsonb[];
      v_source_ids := array[]::uuid[];

      while v_remaining > 0 loop
        v_day_offset := v_cursor / 1440;
        v_day := p_shift_date + v_day_offset;
        v_segment_start := v_cursor % 1440;
        v_segment_minutes := least(v_remaining, 1440 - v_segment_start);
        v_segment_end := v_segment_start + v_segment_minutes;

        select st.*
          into v_stoppage
          from public.pp_shifts s
          join public.pp_stoppages st on st.shift_id = s.id
         where s.business_date = v_day
           and s.shift_code = 'D'
           and st.packer_code = v_packer
           and st.start_minute = v_segment_start
           and st.end_minute >= v_segment_end
           and lower(st.reason_snapshot) like '%no trucks for loading%'
         order by st.created_at desc
         limit 1;

        if found then
          v_original_rows := array_append(
            v_original_rows,
            jsonb_set(to_jsonb(v_stoppage), '{auto_clean_segment_end}', to_jsonb(v_segment_end), true)
          );
          v_source_ids := array_append(v_source_ids, v_stoppage.id);
        elsif exists (
          select 1 from public.pp_shifts s
           where s.business_date = v_day and s.shift_code = 'D'
        ) then
          select exists (
            select 1
              from public.pp_shifts s
              join public.pp_stoppages st on st.shift_id = s.id
             where s.business_date = v_day
               and s.shift_code = 'D'
               and st.packer_code = v_packer
               and st.start_minute < v_segment_end
               and st.end_minute > v_segment_start
          ) into v_overlap;
          if v_overlap then
            v_remaining := -1;
            exit;
          end if;
        end if;

        v_cursor := v_cursor + v_segment_minutes;
        v_remaining := v_remaining - v_segment_minutes;
      end loop;

      if v_remaining < 0 then
        continue;
      end if;

      -- Respect all other stoppage records in the proposed 30-minute window.
      select exists (
        select 1
          from public.pp_shifts s
          join public.pp_stoppages st on st.shift_id = s.id
         where s.shift_code = 'D'
           and s.business_date between v_start_date and v_start_date + 1
           and st.packer_code = v_packer
           and (((s.business_date - v_start_date) * 1440) + st.start_minute) < (v_start_minute + 30)
           and (((s.business_date - v_start_date) * 1440) + st.end_minute) > v_start_minute
           and not (st.id = any(v_source_ids))
      ) into v_overlap;
      if v_overlap then
        continue;
      end if;

      -- Replace each covered No-trucks segment, preserving its remaining tail.
      for v_idx in 1..coalesce(array_length(v_original_rows,1),0) loop
        v_stoppage := jsonb_populate_record(null::public.pp_stoppages, v_original_rows[v_idx]);

        insert into public.pp_auto_packer_cleaning_adjustments
          (auto_shift_date,auto_shift_code,packer_code,original_row)
        values (p_shift_date,v_shift_code,v_packer,v_original_rows[v_idx]);

        delete from public.pp_stoppages where id = v_stoppage.id;

        v_segment_end := (v_original_rows[v_idx]->>'auto_clean_segment_end')::integer;
        if v_stoppage.end_minute > v_segment_end then
          insert into public.pp_stoppages
            (shift_id,packer_code,start_minute,end_minute,category,reason_id,reason_snapshot,
             stoppage_classification,auto_generated,auto_shift_date,auto_shift_code)
          values
            (v_stoppage.shift_id,v_stoppage.packer_code,v_segment_end,v_stoppage.end_minute,
             v_stoppage.category,v_stoppage.reason_id,v_stoppage.reason_snapshot,
             v_stoppage.stoppage_classification,true,p_shift_date,v_shift_code);
        end if;
      end loop;

      insert into public.pp_daily_stoppage_reasons
        (business_date,asset_name,category,stoppage_classification,reason,stoppage_hours,
         start_time,end_time,created_by,auto_generated,auto_shift_date,auto_shift_code)
      values
        (v_start_date,v_asset,'Process','Planned','Packer Cleaning',0.50,
         v_start_time,v_end_time,v_start_creator,true,p_shift_date,v_shift_code)
      on conflict (auto_shift_date,auto_shift_code,asset_name)
        where auto_generated = true
      do update set
        business_date = excluded.business_date,
        category = excluded.category,
        stoppage_classification = excluded.stoppage_classification,
        reason = excluded.reason,
        stoppage_hours = excluded.stoppage_hours,
        start_time = excluded.start_time,
        end_time = excluded.end_time,
        updated_at = now(),
        updated_by = null;
    end loop;
  end loop;
end;
$function$;

-- Automatic Packer Cleaning is movable and must never block an operator's
-- actual stoppage entry. Actual daily-vs-daily and actual-vs-shift overlaps
-- remain rejected.
create or replace function private.reject_overlapping_pp_daily_stoppage_reason()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
declare
  v_start timestamp without time zone;
  v_end timestamp without time zone;
  v_other record;
  v_lock_date date;
begin
  if current_setting('app.auto_packer_cleaning_internal', true) = 'on'
     or coalesce(new.auto_generated, false) then
    return new;
  end if;

  if new.start_time is null or new.end_time is null then
    return new;
  end if;

  v_start := new.business_date::timestamp + new.start_time;
  v_end := new.business_date::timestamp + new.end_time;
  if v_end <= v_start then
    v_end := v_end + interval '1 day';
  end if;

  for v_lock_date in
    select d::date
    from generate_series(new.business_date - 1, new.business_date + 1, interval '1 day') as d
    order by d
  loop
    perform pg_advisory_xact_lock(hashtextextended(new.asset_name || ':' || v_lock_date::text, 0));
  end loop;

  -- Only operator-entered daily reasons participate in actual-vs-actual checks.
  select x.reason, x.asset_name, x.start_at, x.end_at
    into v_other
  from (
    select r.reason, r.asset_name,
           r.business_date::timestamp + r.start_time as start_at,
           (r.business_date::timestamp + r.end_time)
             + case when r.end_time <= r.start_time then interval '1 day' else interval '0' end as end_at
    from public.pp_daily_stoppage_reasons r
    where r.asset_name = new.asset_name
      and r.id is distinct from new.id
      and coalesce(r.auto_generated, false) = false
      and r.start_time is not null
      and r.end_time is not null
      and r.business_date between new.business_date - 1 and new.business_date + 1
  ) x
  where v_start < x.end_at and x.start_at < v_end
  limit 1;

  if found then
    raise exception using
      errcode = '23P01',
      message = format(
        'Stoppage overlaps existing %s for %s (%s to %s). Enter a non-overlapping interval.',
        coalesce(v_other.reason, 'stoppage'), new.asset_name,
        to_char(v_other.start_at, 'DD-MM-YYYY HH24:MI'),
        to_char(v_other.end_at, 'DD-MM-YYYY HH24:MI')
      );
  end if;

  -- Shift-wise actual stoppages remain blockers; automatic Packer Cleaning does not.
  select x.reason, x.asset_name, x.start_at, x.end_at
    into v_other
  from (
    select coalesce(p.reason_snapshot, p.category, 'Shift stoppage') as reason,
           case upper(p.packer_code)
             when 'P1' then 'Packer 1'
             when 'P2' then 'Packer 2'
             when 'P3' then 'Packer 3'
             when 'BULK' then 'Bulk Loading'
             else p.packer_code
           end as asset_name,
           s.business_date::timestamp + make_interval(mins => p.start_minute::integer) as start_at,
           s.business_date::timestamp + make_interval(mins => p.end_minute::integer) as end_at
    from public.pp_stoppages p
    join public.pp_shifts s on s.id = p.shift_id
    where s.business_date between new.business_date - 1 and new.business_date + 1
      and p.start_minute is not null
      and p.end_minute is not null
      and lower(trim(coalesce(nullif(p.reason_snapshot, ''), p.category, ''))) <> 'packer cleaning'
  ) x
  where x.asset_name = new.asset_name
    and v_start < x.end_at
    and x.start_at < v_end
  limit 1;

  if found then
    raise exception using
      errcode = '23P01',
      message = format(
        'Stoppage overlaps existing shift stoppage %s (%s to %s). Enter a non-overlapping interval.',
        coalesce(v_other.reason, 'stoppage'),
        to_char(v_other.start_at, 'DD-MM-YYYY HH24:MI'),
        to_char(v_other.end_at, 'DD-MM-YYYY HH24:MI')
      );
  end if;

  return new;
end;
$function$;

revoke all on function private.reject_overlapping_pp_daily_stoppage_reason() from public;

drop trigger if exists pp_daily_reasons_reject_overlapping_intervals
  on public.pp_daily_stoppage_reasons;

create trigger pp_daily_reasons_reject_overlapping_intervals
before insert or update of business_date, asset_name, start_time, end_time
on public.pp_daily_stoppage_reasons
for each row
execute function private.reject_overlapping_pp_daily_stoppage_reason();
