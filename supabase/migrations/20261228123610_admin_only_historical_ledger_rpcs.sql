-- Admin-only, read-only historical Ledgers RPCs.
-- Existing report RPCs, table policies, and historical data are intentionally unchanged.
create or replace function public.get_admin_dispatch_ledger(
  p_date_from date,
  p_date_to date,
  p_limit integer default 1000
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $function$
begin
  if not private.is_admin() then
    raise exception 'Active administrator access required' using errcode = '42501';
  end if;
  if p_date_from is null or p_date_to is null or p_date_from > p_date_to then
    raise exception 'Select a valid ledger date range';
  end if;
  return public.get_invoice_wise_report_v2(
    p_months => '[]'::jsonb,
    p_date_from => p_date_from,
    p_date_to => p_date_to,
    p_limit => greatest(1, least(coalesce(p_limit, 1000), 1000))
  );
end;
$function$;

create or replace function public.get_admin_scrap_ledger(
  p_date_from date,
  p_date_to date,
  p_limit integer default 500
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $function$
begin
  if not private.is_admin() then
    raise exception 'Active administrator access required' using errcode = '42501';
  end if;
  if p_date_from is null or p_date_to is null or p_date_from > p_date_to then
    raise exception 'Select a valid ledger date range';
  end if;
  return public.get_scrap_invoice_wise_report_v2(
    p_months => '[]'::jsonb,
    p_date_from => p_date_from,
    p_date_to => p_date_to,
    p_limit => greatest(1, least(coalesce(p_limit, 500), 2000))
  );
end;
$function$;

create or replace function public.get_admin_weighbridge_ledger(
  p_date_from date,
  p_date_to date
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $function$
begin
  if not private.is_admin() then
    raise exception 'Active administrator access required' using errcode = '42501';
  end if;
  if p_date_from is null or p_date_to is null or p_date_from > p_date_to then
    raise exception 'Select a valid ledger date range';
  end if;
  return public.get_weighbridge_transaction_report(p_date_from, p_date_to);
end;
$function$;

create or replace function public.get_admin_packing_bags_ledger(
  p_date_from date,
  p_date_to date
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $function$
declare
  v_rows jsonb;
begin
  if not private.is_admin() then
    raise exception 'Active administrator access required' using errcode = '42501';
  end if;
  if p_date_from is null or p_date_to is null or p_date_from > p_date_to then
    raise exception 'Select a valid ledger date range';
  end if;
  select coalesce(
    jsonb_agg(to_jsonb(x) order by x.usage_date, x.bag_code, x.bag_name),
    '[]'::jsonb
  )
  into v_rows
  from public.get_packing_bag_ledger(p_date_from, p_date_to) x;
  return v_rows;
end;
$function$;

create or replace function public.get_admin_packing_plant_ledger(
  p_date_from date,
  p_date_to date
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $function$
declare
  v_rows jsonb;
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
    from public.pp_shifts s
    where s.business_date between p_date_from and p_date_to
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
    jsonb_agg(row_data order by business_date, ledger_type, coalesce(row_data->>'created_at', '')),
    '[]'::jsonb
  )
  into v_rows
  from ledger_rows;
  return v_rows;
end;
$function$;

revoke all on function public.get_admin_dispatch_ledger(date,date,integer) from public, anon, service_role;
revoke all on function public.get_admin_scrap_ledger(date,date,integer) from public, anon, service_role;
revoke all on function public.get_admin_weighbridge_ledger(date,date) from public, anon, service_role;
revoke all on function public.get_admin_packing_bags_ledger(date,date) from public, anon, service_role;
revoke all on function public.get_admin_packing_plant_ledger(date,date) from public, anon, service_role;

grant execute on function public.get_admin_dispatch_ledger(date,date,integer) to authenticated;
grant execute on function public.get_admin_scrap_ledger(date,date,integer) to authenticated;
grant execute on function public.get_admin_weighbridge_ledger(date,date) to authenticated;
grant execute on function public.get_admin_packing_bags_ledger(date,date) to authenticated;
grant execute on function public.get_admin_packing_plant_ledger(date,date) to authenticated;
