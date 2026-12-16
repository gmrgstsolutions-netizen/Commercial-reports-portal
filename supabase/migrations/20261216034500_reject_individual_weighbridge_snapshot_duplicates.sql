-- Reject duplicate identity fields independently in Weighbridge snapshots.
-- A duplicate Pass No / RF CODE must not be accepted merely because the
-- corresponding line_key differs, and duplicate line_keys must be rejected
-- even when their secondary identifiers differ.
do $patch$
declare
  v_definition text;
  v_old_under text := $old$if exists(
      select 1 from jsonb_to_recordset(p_rows) r(line_key text,pass_no text)
      group by upper(trim(r.line_key)),upper(trim(r.pass_no))
      having count(*)>1
    ) then
      raise exception 'Pending snapshot contains duplicate Pass No or line keys';
    end if;$old$;
  v_new_under text := $new$if exists(
      select 1 from jsonb_to_recordset(p_rows) r(line_key text)
      group by upper(btrim(replace(r.line_key,chr(160),' ')))
      having count(*)>1
    ) then
      raise exception 'Pending snapshot contains duplicate line keys';
    end if;
    if exists(
      select 1 from jsonb_to_recordset(p_rows) r(pass_no text)
      group by upper(btrim(replace(r.pass_no,chr(160),' ')))
      having count(*)>1
    ) then
      raise exception 'Pending snapshot contains duplicate Pass No values';
    end if;$new$;
  v_old_outside text := $old$if exists(
      select 1 from jsonb_to_recordset(p_rows) r(line_key text,rf_code text)
      group by upper(trim(r.line_key)),upper(trim(r.rf_code))
      having count(*)>1
    ) then
      raise exception 'Outside Gate snapshot contains duplicate RF CODE or line keys';
    end if;$old$;
  v_new_outside text := $new$if exists(
      select 1 from jsonb_to_recordset(p_rows) r(line_key text)
      group by upper(btrim(replace(r.line_key,chr(160),' ')))
      having count(*)>1
    ) then
      raise exception 'Outside Gate snapshot contains duplicate line keys';
    end if;
    if exists(
      select 1 from jsonb_to_recordset(p_rows) r(rf_code text)
      group by upper(btrim(replace(r.rf_code,chr(160),' ')))
      having count(*)>1
    ) then
      raise exception 'Outside Gate snapshot contains duplicate RF CODE values';
    end if;$new$;
begin
  select pg_get_functiondef('public.replace_weighbridge_snapshot(text,jsonb,text)'::regprocedure)
    into v_definition;
  if position(v_new_under in v_definition)=0 then
    if position(v_old_under in v_definition)=0 then
      raise exception 'Expected Pending duplicate validation block not found; patch aborted';
    end if;
    v_definition:=replace(v_definition,v_old_under,v_new_under);
  end if;
  if position(v_new_outside in v_definition)=0 then
    if position(v_old_outside in v_definition)=0 then
      raise exception 'Expected Outside Gate duplicate validation block not found; patch aborted';
    end if;
    v_definition:=replace(v_definition,v_old_outside,v_new_outside);
  end if;
  execute v_definition;
end
$patch$;
