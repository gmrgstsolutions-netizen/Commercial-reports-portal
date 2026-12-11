-- Repair a prior report-function JSON replacement that also changed running
-- rows and historical aggregates. Keep calendar_date only on stoppage rows.
do $fix$
declare
  v_stop text;
  v_old_json text := $oldjson$'business_date',business_date,'asset_name',asset_name,$oldjson$;
  v_new_json text := $newjson$'business_date',business_date,'calendar_date',case when reason_snapshot='Packer Cleaning' and clean_shift_code='C' then business_date+1 else business_date end,'asset_name',asset_name,$newjson$;
  v_count integer;
  v_first integer;
  v_second integer;
  v_third integer;
  v_relative integer;
begin
  v_stop := pg_get_functiondef('public.get_packing_plant_stoppage_report(date,date)'::regprocedure);
  v_count := (length(v_stop)-length(replace(v_stop,v_new_json,''))) / length(v_new_json);

  if v_count = 3 then
    v_first := strpos(v_stop,v_new_json);
    v_relative := strpos(substr(v_stop,v_first+length(v_new_json)),v_new_json);
    if v_first=0 or v_relative=0 then
      raise exception 'Expected duplicated report calendar_date expressions not found';
    end if;
    v_second := v_first+length(v_new_json)+v_relative-1;

    v_relative := strpos(substr(v_stop,v_second+length(v_new_json)),v_new_json);
    if v_relative=0 then
      raise exception 'Expected historical calendar_date expression not found';
    end if;
    v_third := v_second+length(v_new_json)+v_relative-1;

    -- Restore from the end so earlier offsets remain valid.
    v_stop := overlay(v_stop placing v_old_json from v_third for length(v_new_json));
    v_stop := overlay(v_stop placing v_old_json from v_second for length(v_new_json));
    execute v_stop;
  elsif v_count = 1 then
    -- Corrected original migration already changed only the stoppage projection.
    null;
  else
    raise exception 'Unexpected number of calendar_date JSON expressions: %',v_count;
  end if;
end
$fix$;
