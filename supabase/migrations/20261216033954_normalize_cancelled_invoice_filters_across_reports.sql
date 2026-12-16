-- Normalize cancelled invoice matching consistently across reports and
-- Packing Plant bag-consumption calculations. NBSP is a space; trim outer
-- whitespace and uppercase while preserving ordinary internal spaces.
do $patch$
declare v_def text; v_old text; v_new text;
begin
  select pg_get_functiondef('private.clinker_customer_report_data(date)'::regprocedure) into v_def;
  v_old := $old$where c.invoice_no=upper(btrim(coalesce(s.source_ref,'')))$old$;
  v_new := $new$where upper(btrim(replace(coalesce(c.invoice_no,''),chr(160),' ')))=upper(btrim(replace(coalesce(s.source_ref,''),chr(160),' ')))$new$;
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'Clinker customer cancellation predicate not found'; end if;
    v_def:=replace(v_def,v_old,v_new); execute v_def;
  end if;

  select pg_get_functiondef('private.packing_bag_usage_daily(date,date)'::regprocedure) into v_def;
  v_old := $old$left join private.cement_dispatch_details d on upper(btrim(d.invoice_no))=upper(btrim(s.source_ref))$old$;
  v_new := $new$left join private.cement_dispatch_details d on upper(btrim(replace(d.invoice_no,chr(160),' ')))=upper(btrim(replace(s.source_ref,chr(160),' ')))$new$;
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'Packing bag Cement invoice lookup not found'; end if;
    v_def:=replace(v_def,v_old,v_new);
  end if;
  v_old := $old$left join private.cancelled_dispatch_invoices c on upper(btrim(c.invoice_no))=upper(btrim(s.source_ref))$old$;
  v_new := $new$left join private.cancelled_dispatch_invoices c on upper(btrim(replace(c.invoice_no,chr(160),' ')))=upper(btrim(replace(s.source_ref,chr(160),' ')))$new$;
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'Packing bag cancellation lookup not found'; end if;
    v_def:=replace(v_def,v_old,v_new);
  end if;
  execute v_def;

  select pg_get_functiondef('public.get_month_wise_yearly_report(integer)'::regprocedure) into v_def;
  v_old := $old$upper(trim(c.invoice_no))=upper(trim(coalesce(l.source_ref,'')))$old$;
  v_new := $new$upper(btrim(replace(coalesce(c.invoice_no,''),chr(160),' ')))=upper(btrim(replace(coalesce(l.source_ref,''),chr(160),' ')))$new$;
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'Month-wise cancellation predicate not found'; end if;
    v_def:=replace(v_def,v_old,v_new); execute v_def;
  end if;

  select pg_get_functiondef('public.get_packing_plant_integrated_report(text,date,date)'::regprocedure) into v_def;
  v_old := $old$not exists (select 1 from private.cancelled_dispatch_invoices c where c.invoice_no=d.invoice_no)$old$;
  v_new := $new$not exists (select 1 from private.cancelled_dispatch_invoices c where upper(btrim(replace(coalesce(c.invoice_no,''),chr(160),' ')))=upper(btrim(replace(coalesce(d.invoice_no,''),chr(160),' '))))$new$;
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'Integrated report Cement cancellation predicate not found'; end if;
    v_def:=replace(v_def,v_old,v_new);
  end if;
  v_old := $old$where c.dispatch_date between v_from and v_to$old$;
  v_new := $new$where c.dispatch_date between v_from and v_to
      and not exists(select 1 from private.cancelled_dispatch_invoices x
        where upper(btrim(replace(coalesce(x.invoice_no,''),chr(160),' ')))=upper(btrim(replace(coalesce(c.invoice_no,''),chr(160),' '))))$new$;
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'Integrated report Clinker date predicate not found'; end if;
    v_def:=replace(v_def,v_old,v_new);
  end if;
  execute v_def;

  select pg_get_functiondef('public.get_packing_plant_performance_report(date,date)'::regprocedure) into v_def;
  v_old := $old$not exists(select 1 from private.cancelled_dispatch_invoices c where c.invoice_no=d.invoice_no)$old$;
  v_new := $new$not exists(select 1 from private.cancelled_dispatch_invoices c where upper(btrim(replace(coalesce(c.invoice_no,''),chr(160),' ')))=upper(btrim(replace(coalesce(d.invoice_no,''),chr(160),' '))))$new$;
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'Packing Plant performance cancellation predicate not found'; end if;
    v_def:=replace(v_def,v_old,v_new); execute v_def;
  end if;

  select pg_get_functiondef('public.get_packing_plant_stoppage_report(date,date)'::regprocedure) into v_def;
  v_old := $old$not exists (select 1 from private.cancelled_dispatch_invoices c where c.invoice_no=d.invoice_no)$old$;
  v_new := $new$not exists (select 1 from private.cancelled_dispatch_invoices c where upper(btrim(replace(coalesce(c.invoice_no,''),chr(160),' ')))=upper(btrim(replace(coalesce(d.invoice_no,''),chr(160),' '))))$new$;
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'Packing Plant stoppage cancellation predicate not found'; end if;
    v_def:=replace(v_def,v_old,v_new); execute v_def;
  end if;

  select pg_get_functiondef('public.get_report_daily_totals()'::regprocedure) into v_def;
  v_old := $old$where c.invoice_no=upper(coalesce(nullif(trim(s.source_ref),''),d.invoice_no))$old$;
  v_new := $new$where upper(btrim(replace(coalesce(c.invoice_no,''),chr(160),' ')))=upper(btrim(replace(coalesce(nullif(trim(s.source_ref),''),d.invoice_no,''),chr(160),' ')))$new$;
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'Daily totals cancellation predicate not found'; end if;
    v_def:=replace(v_def,v_old,v_new); execute v_def;
  end if;

  select pg_get_functiondef('public.get_state_district_report(date)'::regprocedure) into v_def;
  v_old := $old$where c.invoice_no=coalesce(nullif(upper(btrim(s.source_ref)),''),dl.invoice_no,di.invoice_no)$old$;
  v_new := $new$where upper(btrim(replace(coalesce(c.invoice_no,''),chr(160),' ')))=upper(btrim(replace(coalesce(nullif(upper(btrim(s.source_ref)),''),dl.invoice_no,di.invoice_no,''),chr(160),' ')))$new$;
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'State district region cancellation predicate not found'; end if;
    v_def:=replace(v_def,v_old,v_new);
  end if;
  v_old := $old$where c.invoice_no=upper(coalesce(btrim(s.source_ref),''))$old$;
  v_new := $new$where upper(btrim(replace(coalesce(c.invoice_no,''),chr(160),' ')))=upper(btrim(replace(coalesce(s.source_ref,''),chr(160),' ')))$new$;
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'State district product cancellation predicate not found'; end if;
    v_def:=replace(v_def,v_old,v_new);
  end if;
  execute v_def;

  select pg_get_functiondef('public.get_trade_non_dispatches(date)'::regprocedure) into v_def;
  v_old := $old$where c.invoice_no=upper(coalesce(btrim(s.source_ref),''))$old$;
  v_new := $new$where upper(btrim(replace(coalesce(c.invoice_no,''),chr(160),' ')))=upper(btrim(replace(coalesce(s.source_ref,''),chr(160),' ')))$new$;
  if position(v_new in v_def)=0 then
    if position(v_old in v_def)=0 then raise exception 'Trade Non-Dispatch cancellation predicate not found'; end if;
    v_def:=replace(v_def,v_old,v_new); execute v_def;
  end if;
end
$patch$;
