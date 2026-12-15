-- STAGING / FEATURE-BRANCH ACCESS ALIGNMENT
-- Active uploader roles may read dispatch reports, while viewer-specific
-- report permissions and date-window checks remain in force.
-- This migration does not grant write access or change uploader RLS policies.

DO $migration$
DECLARE
  r record;
  v_definition text;
  v_updated text;
  v_changed boolean;
  v_role_list constant text := '(''viewer'',''admin'',''uploader'',''dispatch_uploader'',''weighbridge_uploader'')';
  v_admin_uploader_list constant text := '(''admin'',''uploader'',''dispatch_uploader'',''weighbridge_uploader'')';
BEGIN
  FOR r IN
    SELECT p.oid, p.proname
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public'
      AND p.proname = ANY (ARRAY[
        'get_state_district_report',
        'get_trade_non_dispatches',
        'get_invoice_filter_suggestions',
        'get_invoice_wise_report_v2',
        'get_month_wise_yearly_report',
        'get_clinker_customer_report',
        'get_transporter_dispatch_report',
        'get_transporter_day_wise_report'
      ])
  LOOP
    v_definition := pg_get_functiondef(r.oid);
    v_updated := v_definition;

    -- Standard report read gates.
    v_updated := replace(
      v_updated,
      'role in (''viewer'',''admin'')',
      'role in ' || v_role_list
    );

    -- Reports with explicit viewer permission rows: preserve that restriction
    -- for viewers, but allow active uploader roles as operational report users.
    v_updated := replace(
      v_updated,
      'p.role=''admin'' or (p.role=''viewer'' and exists',
      'p.role in ' || v_admin_uploader_list || ' or (p.role=''viewer'' and exists'
    );
    v_updated := replace(
      v_updated,
      'p.role=''admin'' or (p.role=''viewer'' and exists (',
      'p.role in ' || v_admin_uploader_list || ' or (p.role=''viewer'' and exists ('
    );
    v_updated := replace(
      v_updated,
      'p.role=''admin'' or exists(select 1 from private.viewer_report_permissions',
      'p.role in ' || v_admin_uploader_list || ' or exists(select 1 from private.viewer_report_permissions'
    );

    v_changed := v_updated <> v_definition;
    IF NOT v_changed THEN
      RAISE EXCEPTION 'Expected uploader report gate not found in function %', r.proname;
    END IF;

    EXECUTE v_updated;
  END LOOP;
END
$migration$;
