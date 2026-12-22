-- Permit active Uploader accounts to read reports without changing their role.
-- Upload permissions, RLS policies, administrator-only operations and data are unchanged.
-- Viewer-specific report permissions and date windows remain enforced.

CREATE OR REPLACE FUNCTION private.assert_viewer_date_access(p_date date)
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
DECLARE bounds record;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(SELECT auth.uid()) AND p.is_active AND p.role IN ('admin','viewer','uploader')) THEN
    RAISE EXCEPTION 'Active viewer, uploader or administrator access required';
  END IF;
  IF EXISTS (SELECT 1 FROM public.profiles p WHERE p.id=(SELECT auth.uid()) AND p.is_active AND p.role IN ('admin','uploader')) THEN
    RETURN;
  END IF;
  PERFORM private.assert_viewer_device_session();
  IF p_date IS NULL THEN RAISE EXCEPTION 'Select a valid report date'; END IF;
  SELECT * INTO bounds FROM private.viewer_date_bounds();
  IF (bounds.min_date IS NOT NULL AND p_date<bounds.min_date) OR (bounds.max_date IS NOT NULL AND p_date>bounds.max_date) THEN
    RAISE EXCEPTION 'Requested date is outside the date access assigned by the administrator';
  END IF;
END
$function$;

CREATE OR REPLACE FUNCTION private.apply_viewer_date_range(p_date_from date, p_date_to date)
RETURNS TABLE(date_from date, date_to date) LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
DECLARE bounds record; is_privileged_reader boolean; mode text;
BEGIN
  SELECT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=(SELECT auth.uid()) AND p.is_active AND p.role IN ('admin','uploader')) INTO is_privileged_reader;
  IF NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=(SELECT auth.uid()) AND p.is_active AND p.role IN ('admin','viewer','uploader')) THEN
    RAISE EXCEPTION 'Active viewer, uploader or administrator access required';
  END IF;
  IF is_privileged_reader THEN
    IF p_date_from IS NOT NULL AND p_date_to IS NOT NULL AND p_date_from>p_date_to THEN RAISE EXCEPTION 'From date must be before To date'; END IF;
    RETURN QUERY SELECT p_date_from,p_date_to; RETURN;
  END IF;
  SELECT coalesce(a.date_access,'all_dates') INTO mode FROM private.viewer_app_permissions a WHERE a.user_id=(SELECT auth.uid());
  mode:=coalesce(mode,'all_dates');
  IF mode='all_dates' AND p_date_from IS NULL AND p_date_to IS NULL THEN RETURN QUERY SELECT NULL::date,NULL::date; RETURN; END IF;
  SELECT * INTO bounds FROM private.viewer_date_bounds();
  IF p_date_from IS NULL OR p_date_to IS NULL THEN RAISE EXCEPTION 'A From date and To date are required for this report'; END IF;
  IF p_date_from>p_date_to THEN RAISE EXCEPTION 'From date must be before To date'; END IF;
  IF (bounds.min_date IS NOT NULL AND p_date_from<bounds.min_date) OR (bounds.max_date IS NOT NULL AND p_date_to>bounds.max_date) THEN
    RAISE EXCEPTION 'Requested date range is outside the date access assigned by the administrator';
  END IF;
  RETURN QUERY SELECT p_date_from,p_date_to;
END
$function$;

DO $migration$
DECLARE fn record; original_definition text; updated_definition text; changed_count integer:=0;
BEGIN
  FOR fn IN
    SELECT p.oid, p.proname
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.prokind='f'
      AND p.proname = ANY (ARRAY[
        'get_invoice_filter_suggestions','get_invoice_wise_report','get_invoice_wise_report_v2',
        'get_month_wise_yearly_report','get_scrap_invoice_filter_suggestions','get_scrap_invoice_wise_report',
        'get_scrap_invoice_wise_report_v2','get_state_district_report','get_trade_non_dispatches',
        'get_under_loading_report','get_weighbridge_raw_material_report','get_weighbridge_transaction_report'
      ])
  LOOP
    original_definition:=pg_get_functiondef(fn.oid);
    updated_definition:=regexp_replace(original_definition,
      'role[[:space:]]+in[[:space:]]*\([[:space:]]*''viewer''[[:space:]]*,[[:space:]]*''admin''[[:space:]]*\)',
      'role in (''viewer'',''admin'',''uploader'')','gi');
    updated_definition:=regexp_replace(updated_definition,
      'role[[:space:]]+in[[:space:]]*\([[:space:]]*''admin''[[:space:]]*,[[:space:]]*''viewer''[[:space:]]*\)',
      'role in (''admin'',''viewer'',''uploader'')','gi');
    IF updated_definition=original_definition THEN
      RAISE EXCEPTION 'Expected a Viewer/Administrator guard in public.%; no supported role check was found',fn.proname;
    END IF;
    EXECUTE updated_definition;
    changed_count:=changed_count+1;
  END LOOP;
  IF changed_count<>12 THEN RAISE EXCEPTION 'Expected 12 report RPC updates; changed %',changed_count; END IF;
END
$migration$;

COMMENT ON FUNCTION private.assert_viewer_date_access(date) IS 'Enforces active report access. Admin and uploader roles can read all report dates; viewer date windows remain enforced.';
COMMENT ON FUNCTION private.apply_viewer_date_range(date,date) IS 'Enforces active report access. Admin and uploader roles can read requested date ranges; viewer date windows remain enforced.';
