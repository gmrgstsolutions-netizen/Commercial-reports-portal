-- Allow active Uploader accounts to read reports without changing their role.
-- Uploader access is intentionally unrestricted by Viewer date windows.
-- Viewer-specific report and date permissions remain unchanged.
-- Upload RPCs, RLS policies, administrator functions and data are not modified.

CREATE OR REPLACE FUNCTION private.assert_viewer_date_access(p_date date)
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
DECLARE
  bounds record;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = (SELECT auth.uid())
      AND p.is_active
      AND p.role IN ('admin', 'viewer', 'uploader')
  ) THEN
    RAISE EXCEPTION 'Active viewer, uploader or administrator access required';
  END IF;

  -- Administrators and Uploaders can view all report dates.
  IF EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid())
      AND p.is_active
      AND p.role IN ('admin', 'uploader')
  ) THEN
    RETURN;
  END IF;

  -- Preserve the existing Viewer session and assigned-date restrictions.
  PERFORM private.assert_viewer_device_session();

  IF p_date IS NULL THEN
    RAISE EXCEPTION 'Select a valid report date';
  END IF;

  SELECT * INTO bounds FROM private.viewer_date_bounds();
  IF (bounds.min_date IS NOT NULL AND p_date < bounds.min_date)
     OR (bounds.max_date IS NOT NULL AND p_date > bounds.max_date) THEN
    RAISE EXCEPTION 'Requested date is outside the date access assigned by the administrator';
  END IF;
END
$function$;

COMMENT ON FUNCTION private.assert_viewer_date_access(date) IS
'Enforces active account report access. Admin and uploader roles can read all report dates; viewer date windows remain enforced.';
