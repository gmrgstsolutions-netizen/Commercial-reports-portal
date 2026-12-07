alter table public.pp_stoppage_reasons drop constraint if exists pp_stoppage_reasons_category_check;
alter table public.pp_daily_stoppage_reasons drop constraint if exists pp_daily_stoppage_reasons_category_check;
alter table public.pp_stoppages drop constraint if exists pp_stoppages_category_check;

update public.pp_stoppage_reasons set category='Process' where category='Operational';
update public.pp_daily_stoppage_reasons set category='Process' where category='Operational';
update public.pp_stoppages set category='Process' where category='Operational';

alter table public.pp_stoppage_reasons add constraint pp_stoppage_reasons_category_check
  check (category = any (array['Mechanical','Electrical','Instrumentation','Process','Planned']::text[]));
alter table public.pp_daily_stoppage_reasons add constraint pp_daily_stoppage_reasons_category_check
  check (category = any (array['Mechanical','Electrical','Instrumentation','Process','Planned']::text[]));
alter table public.pp_stoppages add constraint pp_stoppages_category_check
  check (category = any (array['Mechanical','Electrical','Instrumentation','Process','Planned']::text[]));