-- Store cancelled invoice keys with the same normalization used by all
-- dispatch sources. Reject duplicate normalized invoice numbers in one upload.
do $patch$
declare
  v_def text;
  v_old text;
  v_new text;
begin
  select pg_get_functiondef('public.save_cancelled_dispatch_invoices(jsonb)'::regprocedure) into v_def;

  v_old := $old$if exists(select 1 from jsonb_to_recordset(p_rows) x(invoice_no text,invoice_date date)
    where nullif(trim(x.invoice_no),'') is null or x.invoice_date is null) then
    raise exception 'Each cancellation requires Invoiceno and Invoicedate'; end if;$old$;
  v_new := $new$if exists(select 1 from jsonb_to_recordset(p_rows) x(invoice_no text,invoice_date date)
    where nullif(btrim(replace(x.invoice_no,chr(160),' ')),'') is null or x.invoice_date is null) then
    raise exception 'Each cancellation requires Invoiceno and Invoicedate'; end if;
  if exists(
    select upper(btrim(replace(invoice_no,chr(160),' ')))
    from jsonb_to_recordset(p_rows) x(invoice_no text)
    group by 1 having count(*)>1
  ) then
    raise exception 'Duplicate normalized cancelled invoice numbers exist in the workbook';
  end if;$new$;
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'Cancelled invoice row validation block not found'; end if;
    v_def:=replace(v_def,v_old,v_new);
  end if;

  v_old := $old$select upper(trim(x.invoice_no)),x.invoice_date,trim(coalesce(x.invoice_type,'')),now(),auth.uid()$old$;
  v_new := $new$select upper(btrim(replace(x.invoice_no,chr(160),' '))),x.invoice_date,trim(coalesce(x.invoice_type,'')),now(),auth.uid()$new$;
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'Cancelled invoice insert normalization not found'; end if;
    v_def:=replace(v_def,v_old,v_new);
  end if;

  v_old := $old$where c.invoice_no in (select upper(coalesce(nullif(trim(s.source_ref),''),d.invoice_no))
    from private.report_saved_lines s
    left join private.cement_dispatch_details d on d.line_key=s.line_key
    where s.kind='invoiced');$old$;
  v_new := $new$where exists(
    select 1 from private.report_saved_lines s
    left join private.cement_dispatch_details d on d.line_key=s.line_key
    where s.kind='invoiced'
      and upper(btrim(replace(coalesce(c.invoice_no,''),chr(160),' ')))=
          upper(btrim(replace(coalesce(nullif(btrim(s.source_ref),''),d.invoice_no,''),chr(160),' ')))
  );$new$;
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'Cancelled invoice matched-count query not found'; end if;
    v_def:=replace(v_def,v_old,v_new);
  end if;
  execute v_def;
end
$patch$;
