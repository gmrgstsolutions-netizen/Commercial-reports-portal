-- Only administrators may modify a saved daily stoppage reason.
-- Keep the original creator and timestamp, and record the administrator who last edited it.
alter table public.pp_daily_stoppage_reasons
  add column if not exists updated_by uuid references auth.users(id);

drop policy if exists "Operators update daily stoppage reasons" on public.pp_daily_stoppage_reasons;
drop policy if exists "Administrators update daily stoppage reasons" on public.pp_daily_stoppage_reasons;

create policy "Administrators update daily stoppage reasons"
on public.pp_daily_stoppage_reasons
for update
to authenticated
using ((select private.is_admin()))
with check ((select private.is_admin()));

create or replace function private.touch_pp_daily_stoppage_reason()
returns trigger
language plpgsql
set search_path = pg_catalog
as $function$
begin
  new.updated_at := now();
  new.updated_by := (select auth.uid());
  return new;
end;
$function$;

drop trigger if exists touch_pp_daily_stoppage_reason on public.pp_daily_stoppage_reasons;
create trigger touch_pp_daily_stoppage_reason
before update on public.pp_daily_stoppage_reasons
for each row execute function private.touch_pp_daily_stoppage_reason();

revoke all on function private.touch_pp_daily_stoppage_reason() from public, anon, authenticated;
