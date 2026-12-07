alter table public.pp_daily_stoppage_reasons
  add column if not exists stoppage_classification text not null default 'Unplanned';

update public.pp_daily_stoppage_reasons
set stoppage_classification = 'Planned'
where lower(trim(coalesce(category, ''))) = 'planned'
  and stoppage_classification = 'Unplanned';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'pp_daily_stoppage_reasons_classification_check'
      and conrelid = 'public.pp_daily_stoppage_reasons'::regclass
  ) then
    alter table public.pp_daily_stoppage_reasons
      add constraint pp_daily_stoppage_reasons_classification_check
      check (stoppage_classification in ('Planned', 'Unplanned'));
  end if;
end $$;
