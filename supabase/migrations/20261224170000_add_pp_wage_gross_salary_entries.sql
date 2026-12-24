create table if not exists public.pp_wage_gross_salaries (
  id uuid primary key default gen_random_uuid(),
  wage_month date not null,
  employee_id uuid not null references public.pp_employees(id) on delete restrict,
  gross_salary numeric(12,2) not null check (gross_salary > 0),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pp_wage_gross_salaries_month_employee_unique unique (wage_month, employee_id),
  constraint pp_wage_gross_salaries_month_start check (extract(day from wage_month) = 1)
);

create index if not exists pp_wage_gross_salaries_month_idx
  on public.pp_wage_gross_salaries (wage_month, employee_id);

alter table public.pp_wage_gross_salaries enable row level security;
grant select, insert, update on public.pp_wage_gross_salaries to authenticated;

create policy "Active users read pp wage gross salaries"
  on public.pp_wage_gross_salaries for select to authenticated
  using (private.is_active_user());

create policy "Admins and uploaders insert pp wage gross salaries"
  on public.pp_wage_gross_salaries for insert to authenticated
  with check (
    private.is_active_user()
    and created_by = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role = any (array['admin'::text, 'uploader'::text])
    )
  );

create policy "Admins and uploaders update pp wage gross salaries"
  on public.pp_wage_gross_salaries for update to authenticated
  using (
    private.is_active_user()
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role = any (array['admin'::text, 'uploader'::text])
    )
  )
  with check (
    private.is_active_user()
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role = any (array['admin'::text, 'uploader'::text])
    )
  );
