create or replace function public.replace_packing_plant_shift_stoppages(p_shift_id uuid, p_stoppages jsonb)
returns void
language plpgsql
security definer
set search_path to 'pg_catalog', 'public', 'private', 'auth'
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
    where id = auth.uid() and role in ('admin', 'uploader')
  ) then
    raise exception 'Uploader or administrator access required';
  end if;

  if jsonb_typeof(coalesce(p_stoppages, '[]'::jsonb)) <> 'array' then
    raise exception 'Stoppage rows must be supplied as a JSON array';
  end if;

  select business_date into v_business_date
  from public.pp_shifts
  where id = p_shift_id
  for update;

  if v_business_date is null then
    raise exception 'Packing Plant shift record not found';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(coalesce(p_stoppages, '[]'::jsonb)) as x(
      packer_code text, start_minute integer, end_minute integer,
      category text, reason_id uuid, reason_snapshot text,
      stoppage_classification text
    )
    where packer_code not in ('P1', 'P2', 'P3', 'BULK')
       or start_minute is null or end_minute is null
       or start_minute < 0 or end_minute > 1440 or end_minute <= start_minute
       or coalesce(nullif(btrim(category), ''), 'Planned')
            not in ('Mechanical', 'Electrical', 'Instrumentation', 'Process', 'Planned')
       or coalesce(nullif(btrim(stoppage_classification), ''), 'Planned')
            not in ('Planned', 'Unplanned')
  ) then
    raise exception 'Invalid stoppage interval, category, or classification supplied';
  end if;

  -- "No trucks for loading" is only the planned residual balance.
  -- An unplanned or differently categorized interval must have its own reason.
  if exists (
    select 1
    from jsonb_to_recordset(coalesce(p_stoppages, '[]'::jsonb)) as x(
      packer_code text, start_minute integer, end_minute integer,
      category text, reason_id uuid, reason_snapshot text,
      stoppage_classification text
    )
    where split_part(lower(trim(coalesce(reason_snapshot, ''))), ' | additional: ', 1) = 'no trucks for loading'
      and (
        coalesce(nullif(btrim(category), ''), 'Planned') <> 'Planned'
        or coalesce(nullif(btrim(stoppage_classification), ''), 'Planned') <> 'Planned'
      )
  ) then
    raise exception 'No trucks for loading can only be recorded as Planned. Select a specific reason for every other stoppage.';
  end if;

  -- Actual stoppages submitted on this screen must not overlap each other.
  if exists (
    with incoming as (
      select e.ordinality as row_no, x.*
      from jsonb_array_elements(coalesce(p_stoppages, '[]'::jsonb))
           with ordinality as e(value, ordinality)
      cross join lateral jsonb_to_record(e.value) as x(
        packer_code text, start_minute integer, end_minute integer,
        category text, reason_id uuid, reason_snapshot text,
        stoppage_classification text
      )
    )
    select 1
    from incoming a
    join incoming b
      on a.row_no < b.row_no
     and a.packer_code = b.packer_code
     and a.start_minute < b.end_minute
     and b.start_minute < a.end_minute
    where split_part(lower(trim(coalesce(a.reason_snapshot, ''))), ' | additional: ', 1)
            not in ('no trucks for loading', 'packer cleaning')
      and split_part(lower(trim(coalesce(b.reason_snapshot, ''))), ' | additional: ', 1)
            not in ('no trucks for loading', 'packer cleaning')
  ) then
    raise exception using
      errcode = '23P01',
      message = 'Actual stoppage intervals overlap for the same packing unit. Keep actual stoppages non-overlapping.';
  end if;

  -- Actual shift stoppages cannot overlap a separately entered Daily Stoppage.
  if exists (
    with incoming as (
      select x.*
      from jsonb_to_recordset(coalesce(p_stoppages, '[]'::jsonb)) as x(
        packer_code text, start_minute integer, end_minute integer,
        category text, reason_id uuid, reason_snapshot text,
        stoppage_classification text
      )
      where split_part(lower(trim(coalesce(x.reason_snapshot, ''))), ' | additional: ', 1)
            not in ('no trucks for loading', 'packer cleaning')
    )
    select 1
    from incoming i
    join public.pp_daily_stoppage_reasons d
      on d.asset_name = case i.packer_code
        when 'P1' then 'Packer 1'
        when 'P2' then 'Packer 2'
        when 'P3' then 'Packer 3'
        when 'BULK' then 'Bulk Loading'
      end
     and coalesce(d.auto_generated, false) = false
     and d.start_time is not null
     and d.end_time is not null
     and d.business_date between v_business_date - 1 and v_business_date + 1
     and (v_business_date::timestamp + make_interval(mins => i.start_minute))
           < (d.business_date::timestamp + d.end_time
              + case when d.end_time <= d.start_time then interval '1 day' else interval '0' end)
     and (d.business_date::timestamp + d.start_time)
           < (v_business_date::timestamp + make_interval(mins => i.end_minute))
  ) then
    raise exception using
      errcode = '23P01',
      message = 'Stoppage overlaps an existing actual Daily Stoppage Reason Entry. Enter a non-overlapping interval.';
  end if;

  v_previous_guard := coalesce(current_setting('app.auto_packer_cleaning_internal', true), 'off');
  perform set_config('app.auto_packer_cleaning_internal', 'on', true);

  delete from public.pp_stoppages where shift_id = p_shift_id;

  insert into public.pp_stoppages (
    shift_id, packer_code, start_minute, end_minute, category, reason_id,
    reason_snapshot, stoppage_classification
  )
  select
    p_shift_id,
    x.packer_code,
    x.start_minute::smallint,
    x.end_minute::smallint,
    coalesce(nullif(btrim(x.category), ''), 'Planned'),
    x.reason_id,
    coalesce(nullif(btrim(x.reason_snapshot), ''), 'No trucks for loading'),
    coalesce(nullif(btrim(x.stoppage_classification), ''), 'Planned')
  from jsonb_to_recordset(coalesce(p_stoppages, '[]'::jsonb)) as x(
    packer_code text, start_minute integer, end_minute integer,
    category text, reason_id uuid, reason_snapshot text,
    stoppage_classification text
  );

  perform set_config('app.auto_packer_cleaning_internal', v_previous_guard, true);
  perform private.run_auto_packer_cleaning_sync(v_business_date);
end;
$function$;
