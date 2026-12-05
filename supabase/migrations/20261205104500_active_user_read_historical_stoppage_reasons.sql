create policy "Active users read historical stoppage reasons" on public.packing_plant_historical_stoppage_reason_daily
for select to authenticated using (private.is_active_user());
