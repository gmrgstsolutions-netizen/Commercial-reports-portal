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

  -- Duration-only entries have no clock interval to compare. Their total is
  -- still validated by the portal against the remaining daily stoppage hours.
  if new.start_time is null or new.end_time is null then
    return new;
  end if;

  v_start := new.business_date::timestamp + new.start_time;
  v_end := new.business_date::timestamp + new.end_time;
  if v_end <= v_start then
    v_end := v_end + interval '1 day';
  end if;

  -- Serialize writes for this section across adjacent business dates so
  -- overnight intervals cannot race with a concurrent insert on the next day.
  for v_lock_date in
    select d::date
    from generate_series(new.business_date - 1, new.business_date + 1, interval '1 day') as d
    order by d
  loop
    perform pg_advisory_xact_lock(hashtextextended(new.asset_name || ':' || v_lock_date::text, 0));
  end loop;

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
        coalesce(v_other.reason, 'stoppage'),
        new.asset_name,
        to_char(v_other.start_at, 'DD-MM-YYYY HH24:MI'),
        to_char(v_other.end_at, 'DD-MM-YYYY HH24:MI')
      );
  end if;

  -- Also check timed stoppages entered through the shift-wise stoppage table.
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