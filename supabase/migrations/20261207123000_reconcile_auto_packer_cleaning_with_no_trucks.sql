-- Mark the remaining No-trucks segments created when a cleaning period is carved out.
alter table public.pp_stoppages
  add column if not exists auto_generated boolean not null default false,
  add column if not exists auto_shift_date date,
  add column if not exists auto_shift_code text;

create table if not exists public.pp_auto_packer_cleaning_adjustments (
  id uuid primary key default gen_random_uuid(),
  auto_shift_date date not null,
  auto_shift_code text not null,
  packer_code text not null,
  original_row jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists pp_auto_packer_cleaning_adjustments_shift_idx
  on public.pp_auto_packer_cleaning_adjustments(auto_shift_date, auto_shift_code, packer_code);
