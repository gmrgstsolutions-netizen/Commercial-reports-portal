-- Validate a complete Weighbridge snapshot before deleting its previous
-- contents. This prevents empty or malformed payloads from silently clearing
-- the current Pending / Outside Gate snapshot.
do $patch$
declare
  v_definition text;
  v_old text := $old$if jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows)>1000
    then raise exception 'Snapshot must contain at most 1000 rows'; end if;
  v_input=jsonb_array_length(p_rows);$old$;
  v_new text := $new$if jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'Snapshot must be a JSON array';
  end if;
  v_input=jsonb_array_length(p_rows);
  if v_input not between 1 and 1000 then
    raise exception 'Snapshot must contain between 1 and 1000 rows; existing snapshot was not changed';
  end if;
  if p_kind='under_loading' then
    if exists(
      select 1 from jsonb_to_recordset(p_rows) r(
        line_key text,pass_no text,vehicle_no text,dc_date date,dc_qty numeric,
        first_date date,first_weight numeric
      )
      where length(coalesce(trim(r.line_key),'')) not between 8 and 200
         or nullif(trim(r.pass_no),'') is null
         or nullif(trim(r.vehicle_no),'') is null
         or r.dc_date is null or r.first_date is null
         or coalesce(r.first_weight,0)<=0 or coalesce(r.dc_qty,0)<=0
    ) then
      raise exception 'Pending snapshot contains invalid rows; every row requires Pass No, Vehicle, DC Date, positive DC Qty and first weighment';
    end if;
    if exists(
      select 1 from jsonb_to_recordset(p_rows) r(line_key text,pass_no text)
      group by upper(trim(r.line_key)),upper(trim(r.pass_no))
      having count(*)>1
    ) then
      raise exception 'Pending snapshot contains duplicate Pass No or line keys';
    end if;
  else
    if exists(
      select 1 from jsonb_to_recordset(p_rows) r(
        line_key text,rf_code text,vehicle_no text,dc_date date,invoice_weight numeric
      )
      where length(coalesce(trim(r.line_key),'')) not between 8 and 200
         or nullif(trim(r.rf_code),'') is null
         or nullif(trim(r.vehicle_no),'') is null
         or r.dc_date is null or r.invoice_weight is null or r.invoice_weight<0
    ) then
      raise exception 'Outside Gate snapshot contains invalid rows; every row requires RF CODE, Vehicle, Date and a non-negative Invoice Weight';
    end if;
    if exists(
      select 1 from jsonb_to_recordset(p_rows) r(line_key text,rf_code text)
      group by upper(trim(r.line_key)),upper(trim(r.rf_code))
      having count(*)>1
    ) then
      raise exception 'Outside Gate snapshot contains duplicate RF CODE or line keys';
    end if;
  end if;$new$;
  v_old_kind text := 'if p_kind not in (''under_loading'',''outside_gate'') then raise exception ''Invalid weighbridge snapshot type''; end if;';
  v_new_kind text := 'if p_kind is null or p_kind not in (''under_loading'',''outside_gate'') then raise exception ''Invalid weighbridge snapshot type''; end if;';
begin
  select pg_get_functiondef('public.replace_weighbridge_snapshot(text,jsonb,text)'::regprocedure)
    into v_definition;
  if position(v_new in v_definition)>0 and position(v_new_kind in v_definition)>0 then
    return;
  end if;
  if position(v_old in v_definition)=0 or position(v_old_kind in v_definition)=0 then
    raise exception 'Expected weighbridge snapshot validation block not found; patch aborted';
  end if;
  v_definition:=replace(v_definition,v_old,v_new);
  v_definition:=replace(v_definition,v_old_kind,v_new_kind);
  execute v_definition;
end
$patch$;
