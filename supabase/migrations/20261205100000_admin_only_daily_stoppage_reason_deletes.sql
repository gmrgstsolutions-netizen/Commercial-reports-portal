-- Limit deletion of saved daily stoppage reasons to active administrators.
-- Shift Incharge and uploader users retain their existing INSERT and SELECT access.
drop policy if exists "Operators delete daily stoppage reasons" on public.pp_daily_stoppage_reasons;

create policy "Administrators delete daily stoppage reasons"
on public.pp_daily_stoppage_reasons
for delete
to authenticated
using ((select private.is_admin()));
