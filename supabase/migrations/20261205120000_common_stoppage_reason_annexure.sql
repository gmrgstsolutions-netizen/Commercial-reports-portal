alter table public.packing_plant_historical_stoppage_reason_daily
  add column if not exists reason_description text;

comment on column public.packing_plant_historical_stoppage_reason_daily.reason_description is
  'Common date/category narrative from the stoppage reason annexure, copied to each packer record that already has stoppage hours. Does not replace category or hours.';
