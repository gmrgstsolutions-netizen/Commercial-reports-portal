-- Compare attendance business dates to the India-local calendar day and
-- reject null shift codes explicitly. Supabase DB sessions use UTC by default.
do $patch$
declare
  v_definition text;
  v_old_date text := 'business_date > current_date';
  v_new_date text := '(business_date > (pg_catalog.now() at time zone ''Asia/Kolkata'')::date)';
  v_old_shift text := 'or shift_code not in (''A'', ''B'', ''C'', ''G'')';
  v_new_shift text := 'or shift_code is null or shift_code not in (''A'', ''B'', ''C'', ''G'')';
begin
  select pg_get_functiondef('public.import_pp_attendance_batch(jsonb,integer)'::regprocedure)
    into v_definition;
  if position(v_new_date in v_definition) = 0 then
    if position(v_old_date in v_definition) = 0 then
      raise exception 'Expected attendance date validation not found; patch aborted.';
    end if;
    v_definition := replace(v_definition,v_old_date,v_new_date);
  end if;
  if position('or shift_code is null' in v_definition) = 0 then
    if position(v_old_shift in v_definition) = 0 then
      raise exception 'Expected attendance shift validation not found; patch aborted.';
    end if;
    v_definition := replace(v_definition,v_old_shift,v_new_shift);
  end if;
  execute v_definition;
end
$patch$;
