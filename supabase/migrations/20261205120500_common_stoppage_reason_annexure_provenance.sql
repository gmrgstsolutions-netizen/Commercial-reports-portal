alter table public.packing_plant_historical_stoppage_reason_daily
  add column if not exists reason_description_source_file text,
  add column if not exists reason_description_uploaded_by uuid references auth.users(id) on delete set null,
  add column if not exists reason_description_uploaded_at timestamptz;

comment on column public.packing_plant_historical_stoppage_reason_daily.reason_description_source_file is
  'Original common reason annexure filename used to populate reason_description.';
comment on column public.packing_plant_historical_stoppage_reason_daily.reason_description_uploaded_by is
  'Authenticated administrator who attached the common reason description.';
comment on column public.packing_plant_historical_stoppage_reason_daily.reason_description_uploaded_at is
  'Timestamp when the common reason description was attached.';
