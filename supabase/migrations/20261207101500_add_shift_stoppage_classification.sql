alter table public.pp_stoppages
  add column if not exists stoppage_classification text not null default 'Unplanned';

update public.pp_stoppages
set stoppage_classification = 'Planned'
where lower(trim(coalesce(category, ''))) = 'planned'
  and stoppage_classification = 'Unplanned';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'pp_stoppages_classification_check'
      and conrelid = 'public.pp_stoppages'::regclass
  ) then
    alter table public.pp_stoppages
      add constraint pp_stoppages_classification_check
      check (stoppage_classification in ('Planned', 'Unplanned'));
  end if;
end $$;
