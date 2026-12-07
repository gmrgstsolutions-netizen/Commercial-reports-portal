create or replace function private.run_auto_packer_cleaning_sync(p_business_date date)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
declare
  v_previous_guard text;
begin
  if p_business_date is null or current_setting('app.auto_packer_cleaning_internal', true) = 'on' then
    return;
  end if;
  v_previous_guard := coalesce(current_setting('app.auto_packer_cleaning_internal', true), 'off');
  perform set_config('app.auto_packer_cleaning_internal', 'on', true);
  perform private.sync_auto_packer_cleaning_for_date(p_business_date);
  perform private.sync_auto_packer_cleaning_for_date(p_business_date - 1);
  perform set_config('app.auto_packer_cleaning_internal', v_previous_guard, true);
end;
$function$;

create or replace function private.sync_auto_packer_cleaning_from_running_interval()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
declare
  v_old_date date;
  v_new_date date;
begin
  if current_setting('app.auto_packer_cleaning_internal', true) = 'on' then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;
  if tg_op in ('UPDATE','DELETE') then
    select business_date into v_old_date from public.pp_shifts where id = old.shift_id;
    if v_old_date is not null then perform private.run_auto_packer_cleaning_sync(v_old_date); end if;
  end if;
  if tg_op in ('INSERT','UPDATE') then
    select business_date into v_new_date from public.pp_shifts where id = new.shift_id;
    if v_new_date is not null and v_new_date is distinct from v_old_date then
      perform private.run_auto_packer_cleaning_sync(v_new_date);
    elsif v_new_date is not null and tg_op = 'INSERT' then
      perform private.run_auto_packer_cleaning_sync(v_new_date);
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$function$;

create or replace function private.sync_auto_packer_cleaning_from_shift()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
begin
  if current_setting('app.auto_packer_cleaning_internal', true) = 'on' then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;
  if tg_op in ('UPDATE','DELETE') then
    perform private.run_auto_packer_cleaning_sync(old.business_date);
  end if;
  if tg_op in ('INSERT','UPDATE') then
    if tg_op = 'INSERT' or new.business_date is distinct from old.business_date or new.shift_code is distinct from old.shift_code then
      perform private.run_auto_packer_cleaning_sync(new.business_date);
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$function$;

create or replace function private.sync_auto_packer_cleaning_from_stoppage()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
declare
  v_old_date date;
  v_new_date date;
begin
  if current_setting('app.auto_packer_cleaning_internal', true) = 'on' then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;
  if tg_op in ('UPDATE','DELETE') then
    select business_date into v_old_date from public.pp_shifts where id = old.shift_id;
    if v_old_date is not null then perform private.run_auto_packer_cleaning_sync(v_old_date); end if;
  end if;
  if tg_op in ('INSERT','UPDATE') then
    select business_date into v_new_date from public.pp_shifts where id = new.shift_id;
    if v_new_date is not null and v_new_date is distinct from v_old_date then
      perform private.run_auto_packer_cleaning_sync(v_new_date);
    elsif v_new_date is not null and tg_op = 'INSERT' then
      perform private.run_auto_packer_cleaning_sync(v_new_date);
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$function$;

create or replace function private.sync_auto_packer_cleaning_from_daily_reason()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
begin
  if current_setting('app.auto_packer_cleaning_internal', true) = 'on' then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;
  if tg_op in ('UPDATE','DELETE') then
    perform private.run_auto_packer_cleaning_sync(old.business_date);
  end if;
  if tg_op in ('INSERT','UPDATE') then
    if tg_op = 'INSERT' or new.business_date is distinct from old.business_date then
      perform private.run_auto_packer_cleaning_sync(new.business_date);
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$function$;

drop trigger if exists pp_running_intervals_auto_packer_cleaning on public.pp_running_intervals;
create trigger pp_running_intervals_auto_packer_cleaning
after insert or update or delete on public.pp_running_intervals
for each row execute function private.sync_auto_packer_cleaning_from_running_interval();

drop trigger if exists pp_shifts_auto_packer_cleaning on public.pp_shifts;
create trigger pp_shifts_auto_packer_cleaning
after insert or update of business_date, shift_code or delete on public.pp_shifts
for each row execute function private.sync_auto_packer_cleaning_from_shift();

drop trigger if exists pp_stoppages_auto_packer_cleaning on public.pp_stoppages;
create trigger pp_stoppages_auto_packer_cleaning
after insert or update or delete on public.pp_stoppages
for each row execute function private.sync_auto_packer_cleaning_from_stoppage();

drop trigger if exists pp_daily_reasons_auto_packer_cleaning on public.pp_daily_stoppage_reasons;
create trigger pp_daily_reasons_auto_packer_cleaning
after insert or update or delete on public.pp_daily_stoppage_reasons
for each row execute function private.sync_auto_packer_cleaning_from_daily_reason();

do $backfill$
declare
  v_date date;
begin
  for v_date in
    select distinct business_date
      from public.pp_shifts
     where shift_code = 'D'
       and business_date >= date '2026-11-24'
     order by business_date
  loop
    perform private.run_auto_packer_cleaning_sync(v_date);
  end loop;
end;
$backfill$;