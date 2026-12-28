-- Production-only report permission, cancellation, Under Loading and Weighbridge corrections.
-- Applied to Supabase Production project arimgpcocnbuumwfxkmp as migration
-- production_report_permissions_cancellation_and_weighbridge_20261222.
-- This migration changes function definitions only; it does not update business rows.

CREATE OR REPLACE FUNCTION private.assert_viewer_report_permission(p_report_key text)
RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','private'
AS $function$
DECLARE v_role text;
BEGIN
  SELECT p.role INTO v_role FROM public.profiles p
  WHERE p.id=(SELECT auth.uid()) AND p.is_active;
  IF v_role IS NULL THEN
    RAISE EXCEPTION 'Active account access required' USING ERRCODE='42501';
  END IF;
  IF v_role='viewer' AND NOT EXISTS (
    SELECT 1 FROM private.viewer_report_permissions v
    WHERE v.user_id=(SELECT auth.uid()) AND v.report_key=p_report_key AND v.allowed
  ) THEN
    RAISE EXCEPTION 'Report permission required: %',p_report_key USING ERRCODE='42501';
  END IF;
END;
$function$;

CREATE OR REPLACE FUNCTION private.is_cancelled_dispatch_invoice(p_invoice_no text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog','private'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM private.cancelled_dispatch_invoices c
    WHERE upper(btrim(coalesce(c.invoice_no,'')))=upper(btrim(coalesce(p_invoice_no,'')))
      AND btrim(coalesce(c.invoice_no,''))<>''
  );
$function$;

CREATE OR REPLACE FUNCTION private.is_cancelled_report_line(p_source_ref text,p_line_key text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog','private'
AS $function$
  SELECT private.is_cancelled_dispatch_invoice(p_source_ref)
  OR EXISTS (
    SELECT 1 FROM private.cement_dispatch_details d
    WHERE upper(btrim(coalesce(d.line_key,'')))=upper(btrim(coalesce(p_line_key,'')))
      AND btrim(coalesce(p_line_key,''))<>''
      AND private.is_cancelled_dispatch_invoice(d.invoice_no)
  );
$function$;

REVOKE ALL ON FUNCTION private.assert_viewer_report_permission(text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION private.is_cancelled_dispatch_invoice(text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION private.is_cancelled_report_line(text,text) FROM PUBLIC,anon,authenticated;

DO $migration$
DECLARE r record; v_oid oid; v_def text; v_new text;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('get_invoice_wise_report','invoice'),
    ('get_invoice_wise_report_v2','invoice'),
    ('get_state_district_report','state'),
    ('get_month_wise_yearly_report','monthly_yearly'),
    ('get_scrap_sales_report','scrap'),
    ('get_scrap_invoice_wise_report','scrap_invoice'),
    ('get_scrap_invoice_wise_report_v2','scrap_invoice'),
    ('get_scrap_invoice_filter_suggestions','scrap_invoice'),
    ('get_trade_non_dispatches','trade'),
    ('get_under_loading_report','under_loading'),
    ('get_weighbridge_raw_material_report','weighbridge_raw_material'),
    ('get_weighbridge_transaction_report','weighbridge_transaction'),
    ('get_weighbridge_report_base','weighbridge'),
    ('get_weighbridge_product_summary','weighbridge')
  ) AS x(function_name,report_key)
  LOOP
    SELECT p.oid INTO v_oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.proname=r.function_name AND p.prokind='f'
    ORDER BY p.pronargs DESC LIMIT 1;
    IF v_oid IS NULL THEN RAISE EXCEPTION 'Expected Production function not found: %',r.function_name; END IF;
    v_def:=pg_get_functiondef(v_oid);
    v_new:=regexp_replace(v_def,E'\nbegin\n',
      E'\nbegin\n  perform private.assert_viewer_report_permission('''||r.report_key||E''');\n','i');
    IF v_new=v_def THEN RAISE EXCEPTION 'Could not add report permission guard to %',r.function_name; END IF;
    EXECUTE v_new;
  END LOOP;

  SELECT p.oid INTO v_oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='get_invoice_wise_report';
  v_def:=pg_get_functiondef(v_oid);
  v_new:=replace(v_def,'where d.dispatch_date>=v_start and d.dispatch_date<v_end',
    'where d.dispatch_date>=v_start and d.dispatch_date<v_end and not private.is_cancelled_dispatch_invoice(d.invoice_no)');
  IF v_new=v_def THEN RAISE EXCEPTION 'Invoice-wise v1 cancellation filter patch did not match'; END IF;
  EXECUTE v_new;

  SELECT p.oid INTO v_oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='get_invoice_wise_report_v2';
  v_def:=pg_get_functiondef(v_oid);
  v_new:=replace(v_def,'where (jsonb_array_length(coalesce(p_months',
    'where not private.is_cancelled_dispatch_invoice(d.invoice_no) and (jsonb_array_length(coalesce(p_months');
  IF v_new=v_def THEN RAISE EXCEPTION 'Invoice-wise v2 cancellation filter patch did not match'; END IF;
  EXECUTE v_new;

  SELECT p.oid INTO v_oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='get_month_wise_yearly_report';
  v_def:=pg_get_functiondef(v_oid);
  v_new:=replace(v_def,
    'and not exists(select 1 from private.cancelled_dispatch_invoices c where upper(trim(c.invoice_no))=upper(trim(coalesce(l.source_ref,''''))))',
    'and not private.is_cancelled_report_line(l.source_ref,l.line_key)');
  IF v_new=v_def THEN RAISE EXCEPTION 'Monthly/yearly cancellation filter patch did not match'; END IF;
  EXECUTE v_new;

  SELECT p.oid INTO v_oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='get_trade_non_dispatches';
  v_def:=pg_get_functiondef(v_oid);
  v_new:=replace(v_def,
    E'and not exists (\n        select 1 from private.cancelled_dispatch_invoices c\n        where c.invoice_no=upper(coalesce(btrim(s.source_ref),''''))\n      )',
    'and not private.is_cancelled_report_line(s.source_ref,s.line_key)');
  IF v_new=v_def THEN RAISE EXCEPTION 'Trade/Non-Trade cancellation filter patch did not match'; END IF;
  EXECUTE v_new;

  SELECT p.oid INTO v_oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='get_transporter_dispatch_report';
  v_def:=pg_get_functiondef(v_oid);
  v_new:=replace(v_def,'and s.report_date between v_fy_start and p_date',
    'and not private.is_cancelled_report_line(s.source_ref,s.line_key)'||E'\n      and s.report_date between v_fy_start and p_date');
  IF v_new=v_def THEN RAISE EXCEPTION 'Transporter dispatch cancellation patch did not match'; END IF;
  EXECUTE v_new;

  SELECT p.oid INTO v_oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='get_transporter_day_wise_report';
  v_def:=pg_get_functiondef(v_oid);
  v_new:=replace(v_def,'where s.kind=''invoiced'' and s.report_date=p_date',
    'where s.kind=''invoiced'' and s.report_date=p_date'||E'\n     and not private.is_cancelled_report_line(s.source_ref,s.line_key)');
  IF v_new=v_def THEN RAISE EXCEPTION 'Transporter day-wise cancellation patch did not match'; END IF;
  EXECUTE v_new;

  SELECT p.oid INTO v_oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='get_pp_dispatch_matches';
  v_def:=pg_get_functiondef(v_oid);
  v_new:=replace(v_def,'where d.dispatch_date between p_date_from and p_date_to',
    'where d.dispatch_date between p_date_from and p_date_to'||E'\n   and not private.is_cancelled_dispatch_invoice(d.invoice_no)');
  IF v_new=v_def THEN RAISE EXCEPTION 'Packing Plant dispatch-match cancellation patch did not match'; END IF;
  EXECUTE v_new;

  SELECT p.oid INTO v_oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='get_under_loading_report';
  v_def:=pg_get_functiondef(v_oid);
  v_new:=replace(v_def,'AND report_date = (SELECT report_date FROM latest_file)',
    E'AND report_date = (SELECT report_date FROM latest_file)\n      AND NOT EXISTS (\n        SELECT 1 FROM private.cement_dispatch_details d\n        WHERE regexp_replace(upper(btrim(coalesce(d.packslip_no, ''''))), ''[^A-Z0-9]'', '''', ''g'')\n          = regexp_replace(upper(btrim(coalesce(source_ref, ''''))), ''[^A-Z0-9]'', '''', ''g'')\n          AND btrim(coalesce(source_ref, '''')) <> ''''\n      )');
  IF v_new=v_def THEN RAISE EXCEPTION 'Under Loading invoiced-packslip patch did not match'; END IF;
  EXECUTE v_new;

  SELECT p.oid INTO v_oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='get_weighbridge_pending_report';
  v_def:=pg_get_functiondef(v_oid);
  v_new:=replace(v_def,
    'if v_role=''viewer'' then perform private.assert_viewer_date_access(p_date); end if;',
    'if v_role=''viewer'' then perform private.assert_viewer_date_access(p_date); perform private.assert_viewer_report_permission(''weighbridge''); end if;');
  IF v_new=v_def THEN RAISE EXCEPTION 'Weighbridge pending permission patch did not match'; END IF;
  v_def:=v_new;
  v_new:=replace(v_def,
    E'when lower(trim(coalesce(w.weigh_type,'''')))=''external'' then ''Store Materials''',
    E'when lower(trim(coalesce(w.weigh_type,'''')))=''external'' and regexp_replace(upper(trim(coalesce(w.material,''''))),''[^A-Z0-9]'','''',''g'') in (''12MM'',''12MMSTONECHIPS'',''12MMM'',''20MM'',''20MMSTONECHIPS'',''20MMSTONESCHIPS'',''CHIPS20MM'') then ''Stone Chips''\n    when lower(trim(coalesce(w.weigh_type,'''')))=''external'' and regexp_replace(upper(trim(coalesce(w.material,''''))),''[^A-Z0-9]'','''',''g'') in (''CHROMESLUDGE'',''SIUDGE'',''SIYDGE'',''SLUDGE'') then ''Chrome Sludge''\n    when lower(trim(coalesce(w.weigh_type,'''')))=''external'' then ''Store Materials'''
  );
  IF position('''Stone Chips''' in v_new)=0 OR position('''Chrome Sludge''' in v_new)=0 THEN
    RAISE EXCEPTION 'Weighbridge pending material normalization patch did not match';
  END IF;
  EXECUTE v_new;

  SELECT p.oid INTO v_oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='get_weighbridge_latest_dates';
  v_def:=pg_get_functiondef(v_oid);
  v_new:=replace(v_def,
    'with date_guard as (select private.assert_viewer_date_access(p_date))',
    'with date_guard as (select private.assert_viewer_date_access(p_date), private.assert_viewer_report_permission(''weighbridge''))');
  IF v_new=v_def THEN RAISE EXCEPTION 'Weighbridge latest-date permission patch did not match'; END IF;
  EXECUTE v_new;
END;
$migration$;
