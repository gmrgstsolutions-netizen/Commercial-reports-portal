-- Cancelled invoices remain in the immutable source/history tables but must
-- not appear in operational invoice, transporter or Packing Plant dispatch
-- reports. Match using the same NBSP/trim/uppercase invoice key as imports.
do $patch$
declare
  v_def text;
  v_old text;
  v_new text;
begin
  select pg_get_functiondef('public.get_invoice_filter_suggestions(text,text,jsonb,date,date)'::regprocedure) into v_def;
  v_old := 'and (p_date_from is null or d.dispatch_date>=p_date_from) and (p_date_to is null or d.dispatch_date<=p_date_to)';
  v_new := v_old || E'\n      and not exists (select 1 from private.cancelled_dispatch_invoices x where upper(btrim(replace(coalesce(x.invoice_no,''''),chr(160),'' ''))) = upper(btrim(replace(coalesce(d.invoice_no,''''),chr(160),'' ''))))';
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'Invoice filter suggestion date predicate not found'; end if;
    v_def:=replace(v_def,v_old,v_new); execute v_def;
  end if;

  v_old := 'and (coalesce(p_transporter,'''')='''' or d.transporter_name ilike ''%''||p_transporter||''%'')';
  v_new := v_old || E'\n    and not exists (select 1 from private.cancelled_dispatch_invoices x where upper(btrim(replace(coalesce(x.invoice_no,''''),chr(160),'' ''))) = upper(btrim(replace(coalesce(d.invoice_no,''''),chr(160),'' ''))))';

  select pg_get_functiondef('public.get_invoice_wise_report(date,text,text,text,text,text,text,text,text,text,text,text,text,integer)'::regprocedure) into v_def;
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'Invoice-wise report predicate not found'; end if;
    v_def:=replace(v_def,v_old,v_new); execute v_def;
  end if;

  select pg_get_functiondef('public.get_invoice_wise_report_v2(jsonb,date,date,text,text,text,text,text,text,text,text,text,text,text,text,integer)'::regprocedure) into v_def;
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'Invoice-wise report v2 predicate not found'; end if;
    v_def:=replace(v_def,v_old,v_new); execute v_def;
  end if;

  select pg_get_functiondef('public.get_pp_dispatch_matches(date,date)'::regprocedure) into v_def;
  v_old := 'and nullif(trim(d.vehicle_no),'''') is not null';
  v_new := v_old || E'\n   and not exists (select 1 from private.cancelled_dispatch_invoices x where upper(btrim(replace(coalesce(x.invoice_no,''''),chr(160),'' ''))) = upper(btrim(replace(coalesce(d.invoice_no,''''),chr(160),'' ''))))';
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'Packing Plant dispatch match predicate not found'; end if;
    v_def:=replace(v_def,v_old,v_new); execute v_def;
  end if;

  select pg_get_functiondef('public.get_transporter_day_wise_report(date)'::regprocedure) into v_def;
  v_old := 'where s.kind=''invoiced'' and s.report_date=p_date';
  v_new := v_old || E'\n     and not exists (select 1 from private.cancelled_dispatch_invoices x where upper(btrim(replace(coalesce(x.invoice_no,''''),chr(160),'' ''))) = upper(btrim(replace(coalesce(dl.invoice_no,di.invoice_no,s.source_ref,''''),chr(160),'' ''))))';
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'Transporter day-wise source predicate not found'; end if;
    v_def:=replace(v_def,v_old,v_new); execute v_def;
  end if;

  select pg_get_functiondef('public.get_transporter_dispatch_report(date)'::regprocedure) into v_def;
  v_old := 'select distinct on (d.line_key) d.line_key,d.transporter_name';
  v_new := 'select distinct on (d.line_key) d.line_key,d.transporter_name,d.invoice_no';
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'Transporter lookup projection not found'; end if;
    v_def:=replace(v_def,v_old,v_new);
  end if;

  v_old := 'where s.kind=''invoiced'' and upper(coalesce(s.product_code,'''')) not like ''CLN%''';
  v_new := v_old || E'\n      and not exists (select 1 from private.cancelled_dispatch_invoices x where upper(btrim(replace(coalesce(x.invoice_no,''''),chr(160),'' ''))) = upper(btrim(replace(coalesce(c.invoice_no,s.source_ref,''''),chr(160),'' ''))))';
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'Transporter Cement source predicate not found'; end if;
    v_def:=replace(v_def,v_old,v_new);
  end if;

  v_old := 'where s.kind=''invoiced'' and upper(coalesce(s.product_code,'''')) like ''CLN%''';
  v_new := v_old || E'\n      and not exists (select 1 from private.cancelled_dispatch_invoices x where upper(btrim(replace(coalesce(x.invoice_no,''''),chr(160),'' ''))) = upper(btrim(replace(coalesce(s.source_ref,''''),chr(160),'' ''))))';
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'Transporter Clinker source predicate not found'; end if;
    v_def:=replace(v_def,v_old,v_new);
  end if;
  execute v_def;
end
$patch$;
