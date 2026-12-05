create table if not exists public.pp_overtime_entries (
  id uuid primary key default gen_random_uuid(),
  business_date date not null,
  employee_id uuid not null references public.pp_employees(id) on delete restrict,
  from_time time without time zone not null,
  to_time time without time zone not null,
  overtime_minutes integer not null check (overtime_minutes between 5 and 1435 and overtime_minutes % 5 = 0),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pp_overtime_entries_time_diff check (from_time <> to_time),
  constraint pp_overtime_entries_employee_date_unique unique (business_date, employee_id)
);

create index if not exists pp_overtime_entries_date_employee_idx
  on public.pp_overtime_entries (business_date, employee_id);

alter table public.pp_overtime_entries enable row level security;
grant select, insert, update, delete on public.pp_overtime_entries to authenticated;

create policy "Active users read pp overtime entries"
  on public.pp_overtime_entries for select to authenticated
  using (private.is_active_user());

create policy "Admins and uploaders insert pp overtime entries"
  on public.pp_overtime_entries for insert to authenticated
  with check (
    private.is_active_user()
    and created_by = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role = any (array['admin'::text, 'uploader'::text])
    )
  );

create policy "Only admins update pp overtime entries"
  on public.pp_overtime_entries for update to authenticated
  using (
    private.is_active_user()
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'::text
    )
  )
  with check (
    private.is_active_user()
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'::text
    )
  );

create policy "Only admins delete pp overtime entries"
  on public.pp_overtime_entries for delete to authenticated
  using (
    private.is_active_user()
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'::text
    )
  );
