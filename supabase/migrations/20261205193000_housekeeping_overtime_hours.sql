alter table public.pp_attendance add column if not exists overtime_hours numeric(8,2) not null default 0;
update public.pp_attendance set overtime_hours = 0 where overtime_hours is null;
alter table public.pp_attendance alter column overtime_hours set default 0;
alter table public.pp_attendance alter column overtime_hours set not null;
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid='public.pp_attendance'::regclass and conname='pp_attendance_overtime_hours_nonnegative') then
    alter table public.pp_attendance add constraint pp_attendance_overtime_hours_nonnegative check (overtime_hours >= 0);
  end if;
end $$;
