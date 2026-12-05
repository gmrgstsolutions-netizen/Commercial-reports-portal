drop policy if exists "Operators manage pp stoppages" on public.pp_stoppages;
create policy "Operators insert pp stoppages" on public.pp_stoppages
for insert to authenticated
with check (
  private.is_active_user()
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = any (array['admin','uploader']::text[])
  )
);
create policy "Administrators update pp stoppages" on public.pp_stoppages
for update to authenticated
using (private.is_admin())
with check (private.is_admin());
create policy "Administrators delete pp stoppages" on public.pp_stoppages
for delete to authenticated
using (private.is_admin());
