-- Track automatic end-of-shift Packer Cleaning entries separately from manual daily reasons.
alter table public.pp_daily_stoppage_reasons
  add column if not exists auto_generated boolean not null default false,
  add column if not exists auto_shift_date date,
  add column if not exists auto_shift_code text;

create unique index if not exists pp_daily_stoppage_reasons_auto_shift_unique
  on public.pp_daily_stoppage_reasons (auto_shift_date, auto_shift_code, asset_name)
  where auto_generated = true;
