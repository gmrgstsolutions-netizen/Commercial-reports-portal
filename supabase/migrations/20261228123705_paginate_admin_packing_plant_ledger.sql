-- Add pagination to the Admin-only Packing Plant historical ledger.
-- The prior two-argument function was introduced in the immediately preceding
-- migration and has no Production portal callers yet.
drop function public.get_admin_packing_plant_ledger(date,date);

create function public.get_admin_packing_plant_ledger(
  p_date_from date,
  p_date_to date,
  p_limit integer default 1000,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $function$
declare
  v_total_count bigint;
  v_rows jsonb;
  v_limit integer := greatest(1, least(coalesce(p_limit, 1000), 1000));
  v_offset integer := greatest(0, coalesce(p_offset, 0));
begin
  if not private.is_admin() then
    raise exception 'Active administrator access required' using errcode = '42501';
  end if;
  if p_date_from is null or p_date_to is null or p_date_from > p_date_to then
    raise exception 'Select a valid ledger date range';
  end if;

  with ledger_rows as (
    select s.business_date, 'Shift'::text as ledger_type,
           to_jsonb(s) || jsonb_build_object('ledger_type', 'Shift') as row_data
    from public.pp_shifts s where s.business_date between p_date_from and p_date_to
    union all
    select sh.business_date, 'Running Interval'::text,
           to_jsonb(i) || jsonb_build_object('ledger_type', 'Running Interval', 'business_date', sh.business_date)
    from public.pp_running_intervals i
    join public.pp_shifts sh on sh.id = i.shift_id
    where sh.business_date between p_date_from and p_date_to
    union all
    select sh.business_date, 'Stoppage'::text,
           to_jsonb(sp) || jsonb_build_object('ledger_type', 'Stoppage', 'business_date', sh.business_date)
    from public.pp_stoppages sp
    join public.pp_shifts sh on sh.id = sp.shift_id
    where sh.business_date between p_date_from and p_date_to
    union all
    select d.business_date, 'Daily Stoppage Reason'::text,
           to_jsonb(d) || jsonb_build_object('ledger_type', 'Daily Stoppage Reason')
    from public.pp_daily_stoppage_reasons d
    where d.business_date between p_date_from and p_date_to
    union all
    select h.business_date, 'Historical Stoppage Reason'::text,
           to_jsonb(h) || jsonb_build_object('ledger_type', 'Historical Stoppage Reason')
    from public.packing_plant_historical_stoppage_reason_daily h
    where h.business_date between p_date_from and p_date_to
    union all
    select g.business_date, 'Grade-wise Production'::text,
           to_jsonb(g) || jsonb_build_object('ledger_type', 'Grade-wise Production')
    from public.packing_plant_grade_performance_daily g
    where g.business_date between p_date_from and p_date_to
  )
  select count(*) into v_total_count from ledger_rows;

  with ledger_rows as (
    select s.business_date, 'Shift'::text as ledger_type,
           to_jsonb(s) || jsonb_build_object('ledger_type', 'Shift') as row_data
    from public.pp_shifts s where s.business_date between p_date_from and p_date_to
    union all
    select sh.business_date, 'Running Interval'::text,
           to_jsonb(i) || jsonb_build_object('ledger_type', 'Running Interval', 'business_date', sh.business_date)
    from public.pp_running_intervals i
    join public.pp_shifts sh on sh.id = i.shift_id
    where sh.business_date between p_date_from and p_date_to
    union all
    select sh.business_date, 'Stoppage'::text,
           to_jsonb(sp) || jsonb_build_object('ledger_type', 'Stoppage', 'business_date', sh.business_date)
    from public.pp_stoppages sp
    join public.pp_shifts sh on sh.id = sp.shift_id
    where sh.business_date between p_date_from and p_date_to
    union all
    select d.business_date, 'Daily Stoppage Reason'::text,
           to_jsonb(d) || jsonb_build_object('ledger_type', 'Daily Stoppage Reason')
    from public.pp_daily_stoppage_reasons d
    where d.business_date between p_date_from and p_date_to
    union all
    select h.business_date, 'Historical Stoppage Reason'::text,
           to_jsonb(h) || jsonb_build_object('ledger_type', 'Historical Stoppage Reason')
    from public.packing_plant_historical_stoppage_reason_daily h
    where h.business_date between p_date_from and p_date_to
    union all
    select g.business_date, 'Grade-wise Production'::text,
           to_jsonb(g) || jsonb_build_object('ledger_type', 'Grade-wise Production')
    from public.packing_plant_grade_performance_daily g
    where g.business_date between p_date_from and p_date_to
  )
  select coalesce(
    jsonb_agg(page.row_data order by page.business_date, page.ledger_type, coalesce(page.row_data->>'created_at', '')),
    '[]'::jsonb
  )
  into v_rows
  from (
    select business_date, ledger_type, row_data
    from ledger_rows
    order by business_date, ledger_type, coalesce(row_data->>'created_at', ''), row_data::text
    offset v_offset limit v_limit
  ) page;

  return jsonb_build_object(
    'total_count', v_total_count,
    'limit', v_limit,
    'offset', v_offset,
    'rows', coalesce(v_rows, '[]'::jsonb)
  );
end;
$function$;

revoke all on function public.get_admin_packing_plant_ledger(date,date,integer,integer) from public, anon, service_role;
grant execute on function public.get_admin_packing_plant_ledger(date,date,integer,integer) to authenticated;
