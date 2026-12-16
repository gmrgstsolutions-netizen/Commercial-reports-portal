-- Move automatic 30-minute Packer Cleaning to the final 30 minutes of each
-- eligible A/B/C shift. A shift qualifies only when the packer ran during it.
-- The existing overlap and residual No-trucks checks remain in force.
--
-- This patches the existing function definition rather than duplicating its
-- large implementation. It is intentionally idempotent for environments
-- where the function already contains the corrected placement logic.
do $migration$
declare
  v_definition text;
  v_old text := $old$select max(((s.business_date - p_shift_date) * 1440) + ri.end_minute)
        into v_candidate
        from public.pp_shifts s
        join public.pp_running_intervals ri on ri.shift_id = s.id
       where s.shift_code = 'D'
         and s.business_date between p_shift_date and p_shift_date + 1
         and ri.packer_code = v_packer
         and (((s.business_date - p_shift_date) * 1440) + ri.start_minute) < v_shift_end
         and (((s.business_date - p_shift_date) * 1440) + ri.end_minute) > v_shift_start
         and (((s.business_date - p_shift_date) * 1440) + ri.end_minute) <= v_shift_end;$old$;
  v_new text := $new$select (v_shift_end - 30)
        into v_candidate
        where exists (
          select 1
            from public.pp_shifts s
            join public.pp_running_intervals ri on ri.shift_id = s.id
           where s.shift_code = 'D'
             and s.business_date between p_shift_date and p_shift_date + 1
             and ri.packer_code = v_packer
             and (((s.business_date - p_shift_date) * 1440) + ri.start_minute) < v_shift_end
             and (((s.business_date - p_shift_date) * 1440) + ri.end_minute) > v_shift_start
             and (((s.business_date - p_shift_date) * 1440) + ri.end_minute) <= v_shift_end
        );$new$;
begin
  select pg_get_functiondef(
    'private.sync_auto_packer_cleaning_for_date(date)'::regprocedure
  ) into v_definition;

  if position(v_new in v_definition) > 0 then
    return;
  end if;

  if position(v_old in v_definition) = 0 then
    raise exception 'Expected Packer Cleaning placement logic not found; migration aborted.';
  end if;

  execute replace(v_definition, v_old, v_new);
end
$migration$;
