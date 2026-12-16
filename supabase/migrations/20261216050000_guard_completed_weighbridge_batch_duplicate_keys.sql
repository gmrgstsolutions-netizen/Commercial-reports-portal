DO $migration$
DECLARE
  v_def text;
  v_marker text := '  insert into private.weighbridge_completed(';
  v_guard text := $guard$  if exists (
    select 1
    from jsonb_to_recordset(p_rows) r(line_key text)
    group by upper(btrim(replace(coalesce(r.line_key,''),chr(160),' ')))
    having count(*) > 1
  ) then
    raise exception 'Completed weighment upload contains duplicate line keys; no rows were saved';
  end if;

  insert into private.weighbridge_completed($guard$;
BEGIN
  v_def := pg_get_functiondef('public.save_weighbridge_completed(jsonb,text)'::regprocedure);
  IF length(v_def) - length(replace(v_def, v_marker, '')) <> length(v_marker) THEN
    RAISE EXCEPTION 'Expected exactly one completed weighbridge insert marker; refusing change';
  END IF;
  EXECUTE replace(v_def, v_marker, v_guard);
END
$migration$;
