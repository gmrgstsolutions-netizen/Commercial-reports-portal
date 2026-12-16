-- The general uploader and the dedicated Weighbridge uploader must be able
-- to use Weighbridge reports. Dispatch-only uploaders remain excluded.
-- Normalize cancelled invoice matching using the shared invoice-key rule.
do $patch$
declare v_def text; v_old text; v_new text;
begin
  select pg_get_functiondef('public.get_weighbridge_latest_dates(date)'::regprocedure) into v_def;
  v_old:='p.role in(''admin'',''uploader'',''viewer'')';
  v_new:='p.role in(''admin'',''uploader'',''weighbridge_uploader'',''viewer'')';
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'Latest dates role predicate not found'; end if;
    v_def:=replace(v_def,v_old,v_new); execute v_def;
  end if;

  select pg_get_functiondef('public.get_weighbridge_outside_report(date)'::regprocedure) into v_def;
  v_old:='role in(''admin'',''uploader'',''viewer'')';
  v_new:='role in(''admin'',''uploader'',''weighbridge_uploader'',''viewer'')';
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'Outside report role predicate not found'; end if;
    v_def:=replace(v_def,v_old,v_new); execute v_def;
  end if;

  select pg_get_functiondef('public.get_weighbridge_pending_report(date)'::regprocedure) into v_def;
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'Pending report role predicate not found'; end if;
    v_def:=replace(v_def,v_old,v_new); execute v_def;
  end if;

  select pg_get_functiondef('public.get_weighbridge_product_summary(date)'::regprocedure) into v_def;
  v_old:='role in (''viewer'',''admin'',''uploader'')';
  v_new:='role in (''viewer'',''admin'',''uploader'',''weighbridge_uploader'')';
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'Product summary role predicate not found'; end if;
    v_def:=replace(v_def,v_old,v_new); execute v_def;
  end if;

  select pg_get_functiondef('public.get_weighbridge_report_base(date)'::regprocedure) into v_def;
  v_old:='role in(''admin'',''uploader'',''viewer'')';
  v_new:='role in(''admin'',''uploader'',''weighbridge_uploader'',''viewer'')';
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'Report base role predicate not found'; end if;
    v_def:=replace(v_def,v_old,v_new); execute v_def;
  end if;

  select pg_get_functiondef('public.get_weighbridge_raw_material_report(date,date,text,text,text,text,text,text,text,text,integer)'::regprocedure) into v_def;
  v_old:='role in (''viewer'',''admin'')';
  v_new:='role in (''viewer'',''admin'',''uploader'',''weighbridge_uploader'')';
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'Raw material report role predicate not found'; end if;
    v_def:=replace(v_def,v_old,v_new); execute v_def;
  end if;

  select pg_get_functiondef('public.get_weighbridge_transaction_report(date,date)'::regprocedure) into v_def;
  v_old:='role in (''viewer'',''admin'')';
  v_new:='role in (''viewer'',''admin'',''uploader'',''weighbridge_uploader'')';
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'Transaction report role predicate not found'; end if;
    v_def:=replace(v_def,v_old,v_new);
  end if;

  v_old:='where c.invoice_no=upper(coalesce(nullif(btrim(s.source_ref),''''),nullif(btrim(d.invoice_no),''''),''''))';
  v_new:='where upper(btrim(replace(coalesce(c.invoice_no,''''),chr(160),'' ''))) = upper(btrim(replace(coalesce(nullif(btrim(s.source_ref),''''),nullif(btrim(d.invoice_no),''''),''''),chr(160),'' '')))';
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'Cement cancelled invoice match not found'; end if;
    v_def:=replace(v_def,v_old,v_new);
  end if;
  v_old:='where c.invoice_no=upper(btrim(d.invoice_no))';
  v_new:='where upper(btrim(replace(coalesce(c.invoice_no,''''),chr(160),'' ''))) = upper(btrim(replace(coalesce(d.invoice_no,''''),chr(160),'' '')))';
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'Clinker cancelled invoice match not found'; end if;
    v_def:=replace(v_def,v_old,v_new);
  end if;
  execute v_def;
end
$patch$;
