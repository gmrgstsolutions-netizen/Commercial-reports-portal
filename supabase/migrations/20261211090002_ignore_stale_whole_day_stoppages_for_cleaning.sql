-- Ignore stale whole-day No-trucks placeholders when more detailed intervals
-- exist for the same asset/shift. Keep the original rows intact for audit.
-- Also prevent anonymous execution of the shift-replacement SECURITY DEFINER RPC.
do $fix$
declare
  v_cleaner text;
  v_report text;
  v_old_overlap text := 'and not (st.id = any(v_source_ids))';
  v_new_overlap text := $overlap$and not (st.id = any(v_source_ids))
           and not (
             st.start_minute=0 and st.end_minute=1440
             and lower(st.reason_snapshot) like '%no trucks for loading%'
             and exists (
               select 1 from public.pp_stoppages detailed
                where detailed.shift_id=st.shift_id
                  and detailed.packer_code=st.packer_code
                  and (detailed.start_minute>0 or detailed.end_minute<1440)
                  and lower(detailed.reason_snapshot) like '%no trucks for loading%'
             )
           )$overlap$;
  v_old_join text := $oldjoin$
      from public.pp_stoppages
      order by shift_id,packer_code,start_minute,end_minute,category,reason_snapshot,stoppage_classification,created_at,id
$oldjoin$;
  v_new_join text := $newjoin$
      from public.pp_stoppages st
      where not (
        st.start_minute=0 and st.end_minute=1440
        and lower(st.reason_snapshot) like '%no trucks for loading%'
        and exists (
          select 1 from public.pp_stoppages detailed
          where detailed.shift_id=st.shift_id
            and detailed.packer_code=st.packer_code
            and (detailed.start_minute>0 or detailed.end_minute<1440)
            and lower(detailed.reason_snapshot) like '%no trucks for loading%'
        )
      )
      order by shift_id,packer_code,start_minute,end_minute,category,reason_snapshot,stoppage_classification,created_at,id
$newjoin$;
begin
  v_cleaner := pg_get_functiondef('private.sync_auto_packer_cleaning_for_date(date)'::regprocedure);
  if position(v_new_overlap in v_cleaner)=0 then
    if position(v_old_overlap in v_cleaner)=0 then
      raise exception 'Expected stoppage overlap guard not found; refusing partial update';
    end if;
    v_cleaner := replace(v_cleaner,v_old_overlap,v_new_overlap);
    execute v_cleaner;
  end if;

  v_report := pg_get_functiondef('public.get_packing_plant_stoppage_report(date,date)'::regprocedure);
  if position(v_new_join in v_report)=0 then
    if position(v_old_join in v_report)=0 then
      raise exception 'Expected distinct stoppage projection not found; refusing partial update';
    end if;
    v_report := replace(v_report,v_old_join,v_new_join);
    execute v_report;
  end if;

  execute 'revoke all on function public.replace_packing_plant_shift_stoppages(uuid,jsonb) from public, anon';
  execute 'grant execute on function public.replace_packing_plant_shift_stoppages(uuid,jsonb) to authenticated';

  -- Rebuild 10-Dec and the preceding date for overnight C-shift ownership.
  perform private.run_auto_packer_cleaning_sync(date '2026-12-10');
end
$fix$;
