-- DRAFT ONLY — DO NOT EXECUTE AGAINST PRODUCTION WITHOUT EXPLICIT APPROVAL.
-- Scope: upload-status banner RPC only. No other functions, tables, data, grants,
-- policies, or Import Helper configuration are changed by this script.
-- Read-only audit on 20-Dec-2026 confirmed that report_uploads lags dedicated
-- current-source imports. This RPC returns source-specific timestamps to APK.

CREATE OR REPLACE FUNCTION public.get_latest_data_upload_details()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
DECLARE
  v_dispatch_report timestamptz;
  v_cement_source timestamptz;
  v_clinker_source timestamptz;
  v_under_loading_source timestamptz;
  v_scrap_source timestamptz;
  v_dispatch timestamptz;
  v_weighbridge timestamptz;
  v_latest timestamptz;
  v_report_type text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = (SELECT auth.uid()) AND is_active
  ) THEN
    RAISE EXCEPTION 'Active report access required';
  END IF;

  SELECT max(uploaded_at) INTO v_dispatch_report
  FROM public.report_uploads;
  SELECT max(updated_at) INTO v_cement_source
  FROM private.cement_dispatch_details;
  SELECT max(imported_at) INTO v_clinker_source
  FROM private.clinker_dispatch_invoices;
  SELECT max(uploaded_at) INTO v_under_loading_source
  FROM private.dispatch_under_loading_current;
  SELECT max(uploaded_at) INTO v_scrap_source
  FROM private.scrap_sales;
  SELECT max(uploaded_at) INTO v_weighbridge
  FROM private.weighbridge_upload_log;

  -- The ERP Import Helper writes to dedicated current-source tables. Compare
  -- those timestamps with the generic report_uploads log for dispatch freshness.
  v_dispatch := greatest(
    v_dispatch_report,v_cement_source,v_clinker_source,v_under_loading_source
  );

  IF v_dispatch IS NULL AND v_weighbridge IS NULL THEN
    v_latest := NULL;
    v_report_type := '';
  ELSIF v_weighbridge IS NOT NULL AND (v_dispatch IS NULL OR v_weighbridge > v_dispatch) THEN
    v_latest := v_weighbridge;
    v_report_type := 'Weighbridge Report';
  ELSE
    v_latest := v_dispatch;
    v_report_type := 'Dispatch Report';
  END IF;

  RETURN jsonb_build_object(
    'uploaded_at',v_latest,
    'report_type',v_report_type,
    'dispatch_uploaded_at',v_dispatch,
    'scrap_uploaded_at',v_scrap_source,
    'weighbridge_uploaded_at',v_weighbridge
  );
END
$function$;
