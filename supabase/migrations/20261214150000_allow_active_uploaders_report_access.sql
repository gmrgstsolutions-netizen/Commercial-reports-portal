-- STAGING ONLY: allow active operational uploader roles to read reports.
-- Keep viewer device/date controls intact; uploader roles use their own authenticated profile.
CREATE OR REPLACE FUNCTION private.assert_viewer_date_access(p_date date)
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
DECLARE bounds record; current_role text;
BEGIN
  SELECT p.role INTO current_role
  FROM public.profiles p
  WHERE p.id=(SELECT auth.uid()) AND p.is_active;

  IF current_role IS NULL OR current_role NOT IN ('admin','viewer','uploader','dispatch_uploader','weighbridge_uploader') THEN
    RAISE EXCEPTION 'Active viewer, uploader or administrator access required';
  END IF;

  IF current_role='admin' THEN RETURN; END IF;

  IF current_role='viewer' THEN
    PERFORM private.assert_viewer_device_session();
  END IF;

  IF p_date IS NULL THEN RAISE EXCEPTION 'Select a valid report date'; END IF;

  SELECT * INTO bounds FROM private.viewer_date_bounds();
  IF (bounds.min_date IS NOT NULL AND p_date<bounds.min_date)
     OR (bounds.max_date IS NOT NULL AND p_date>bounds.max_date) THEN
    RAISE EXCEPTION 'Requested date is outside the date access assigned by the administrator';
  END IF;
END
$function$;

CREATE OR REPLACE FUNCTION private.assert_viewer_month_access(p_month date)
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
DECLARE bounds record; month_start date; month_end date; current_role text;
BEGIN
  SELECT p.role INTO current_role
  FROM public.profiles p
  WHERE p.id=(SELECT auth.uid()) AND p.is_active;

  IF current_role IS NULL OR current_role NOT IN ('admin','viewer','uploader','dispatch_uploader','weighbridge_uploader') THEN
    RAISE EXCEPTION 'Active viewer, uploader or administrator access required';
  END IF;
  IF current_role='admin' THEN RETURN; END IF;
  IF p_month IS NULL THEN RAISE EXCEPTION 'Select a valid report month'; END IF;

  SELECT * INTO bounds FROM private.viewer_date_bounds();
  month_start:=date_trunc('month',p_month)::date;
  month_end:=(month_start+interval '1 month-1 day')::date;
  IF (bounds.min_date IS NOT NULL AND month_start<bounds.min_date)
     OR (bounds.max_date IS NOT NULL AND month_end>bounds.max_date) THEN
    RAISE EXCEPTION 'This monthly report requires date access covering the full month';
  END IF;
END
$function$;

CREATE OR REPLACE FUNCTION private.apply_viewer_date_range(p_date_from date,p_date_to date)
RETURNS TABLE(date_from date,date_to date)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
DECLARE bounds record; current_role text; mode text;
BEGIN
  SELECT p.role INTO current_role
  FROM public.profiles p
  WHERE p.id=(SELECT auth.uid()) AND p.is_active;

  IF current_role IS NULL OR current_role NOT IN ('admin','viewer','uploader','dispatch_uploader','weighbridge_uploader') THEN
    RAISE EXCEPTION 'Active viewer, uploader or administrator access required';
  END IF;
  IF current_role='admin' THEN
    RETURN QUERY SELECT p_date_from,p_date_to;
    RETURN;
  END IF;

  SELECT coalesce(a.date_access,'all_dates') INTO mode
  FROM private.viewer_app_permissions a
  WHERE a.user_id=(SELECT auth.uid());
  mode:=coalesce(mode,'all_dates');

  IF mode='all_dates' AND p_date_from IS NULL AND p_date_to IS NULL THEN
    RETURN QUERY SELECT NULL::date,NULL::date;
    RETURN;
  END IF;
  SELECT * INTO bounds FROM private.viewer_date_bounds();
  IF p_date_from IS NULL OR p_date_to IS NULL THEN
    RAISE EXCEPTION 'A From date and To date are required for this report';
  END IF;
  IF p_date_from>p_date_to THEN RAISE EXCEPTION 'From date must be before To date'; END IF;
  IF (bounds.min_date IS NOT NULL AND p_date_from<bounds.min_date)
     OR (bounds.max_date IS NOT NULL AND p_date_to>bounds.max_date) THEN
    RAISE EXCEPTION 'Requested date range is outside the date access assigned by the administrator';
  END IF;
  RETURN QUERY SELECT p_date_from,p_date_to;
END
$function$;