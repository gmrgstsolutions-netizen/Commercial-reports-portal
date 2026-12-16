-- Uploader attendance writes must use the validated atomic RPC. Admins
-- retain direct INSERT/UPSERT for correction and replacement workflows.
drop policy if exists "Admins and uploaders submit attendance" on public.pp_attendance;
create policy "Only admins insert attendance"
on public.pp_attendance
for insert
to authenticated
with check (
  private.is_active_user()
  and private.is_admin()
  and created_by = auth.uid()
);
