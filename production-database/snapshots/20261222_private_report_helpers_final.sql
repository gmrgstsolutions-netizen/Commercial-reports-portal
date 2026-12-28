-- Canonical final Production private helper definitions.
-- These functions are SECURITY DEFINER and their EXECUTE ACL is restricted
-- to the postgres owner; public report RPCs call them from their definer context.

CREATE OR REPLACE FUNCTION private.assert_viewer_report_permission(p_report_key text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'private'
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
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'private'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM private.cancelled_dispatch_invoices c
    WHERE c.invoice_no=upper(btrim(coalesce(p_invoice_no,'')))
      AND btrim(coalesce(p_invoice_no,''))<>''
  );
$function$;

CREATE OR REPLACE FUNCTION private.is_cancelled_report_line(p_source_ref text, p_line_key text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'private'
AS $function$
  SELECT private.is_cancelled_dispatch_invoice(p_source_ref)
  OR EXISTS (
    SELECT 1
    FROM private.cement_dispatch_details d
    JOIN private.cancelled_dispatch_invoices c ON c.invoice_no=d.invoice_no
    WHERE d.line_key=coalesce(p_line_key,'')
      AND coalesce(p_line_key,'')<>''
  );
$function$;

REVOKE ALL ON FUNCTION private.assert_viewer_report_permission(text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION private.is_cancelled_dispatch_invoice(text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION private.is_cancelled_report_line(text,text) FROM PUBLIC,anon,authenticated;
