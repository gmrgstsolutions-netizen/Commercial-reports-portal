-- PostgreSQL does not accept the compact interval literal '1 month-1 day'.
-- Use two valid interval operands so non-admin monthly access checks work.
do $patch$
declare
  v_def text;
  v_old text := $old$month_end:=(month_start+interval '1 month-1 day')::date;$old$;
  v_new text := $new$month_end:=(month_start+interval '1 month' - interval '1 day')::date;$new$;
begin
  select pg_get_functiondef('private.assert_viewer_month_access(date)'::regprocedure) into v_def;
  if position(v_new in v_def)>0 then return; end if;
  if position(v_old in v_def)=0 then raise exception 'Expected month-end interval expression not found'; end if;
  v_def:=replace(v_def,v_old,v_new);
  execute v_def;
end
$patch$;
