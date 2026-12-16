-- PostgreSQL CURRENT_ROLE is a built-in session-role expression. Do not use
-- current_role as a PL/pgSQL variable: it resolves to the function owner
-- (postgres) inside SECURITY DEFINER functions and rejects valid portal users.
do $patch$
declare v_def text;
begin
  select pg_get_functiondef('private.apply_viewer_date_range(date,date)'::regprocedure) into v_def;
  if position('v_current_role' in v_def)=0 then
    if position('current_role text' in v_def)=0 then raise exception 'apply_viewer_date_range variable not found'; end if;
    v_def:=replace(v_def,'current_role','v_current_role');
    execute v_def;
  end if;

  select pg_get_functiondef('private.assert_viewer_date_access(date)'::regprocedure) into v_def;
  if position('v_current_role' in v_def)=0 then
    if position('current_role text' in v_def)=0 then raise exception 'assert_viewer_date_access variable not found'; end if;
    v_def:=replace(v_def,'current_role','v_current_role');
    execute v_def;
  end if;

  select pg_get_functiondef('private.assert_viewer_month_access(date)'::regprocedure) into v_def;
  if position('v_current_role' in v_def)=0 then
    if position('current_role text' in v_def)=0 then raise exception 'assert_viewer_month_access variable not found'; end if;
    v_def:=replace(v_def,'current_role','v_current_role');
    execute v_def;
  end if;
end
$patch$;
