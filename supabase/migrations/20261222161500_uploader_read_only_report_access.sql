-- Permit active uploader accounts to read existing reports without changing their role.
-- Existing upload permissions remain unchanged; admin-only maintenance stays admin-only.
-- Viewer report/date restrictions remain in place for viewer accounts.

DO $migration$
DECLARE
  r record;
  v_definition text;
  v_updated text;
  v_count integer := 0;
BEGIN
  FOR r IN
    SELECT p.oid
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE p.prokind = 'f'
      AND n.nspname IN ('public', 'private')
      AND p.proname NOT LIKE 'admin\\_%' ESCAPE '\\\\'
      AND (
        pg_get_functiondef(p.oid) ~* 'role[[:space:]]+in[[:space:]]*\([[:space:]]*''viewer''[[:space:]]*,[[:space:]]*''admin'''
        OR pg_get_functiondef(p.oid) ~* 'role[[:space:]]+in[[:space:]]*\([[:space:]]*''admin''[[:space:]]*,[[:space:]]*''viewer'''
      )
  LOOP
    v_definition := pg_get_functiondef(r.oid);
    v_updated := regexp_replace(
      v_definition,
      'role[[:space:]]+in[[:space:]]*\([[:space:]]*''viewer''[[:space:]]*,[[:space:]]*''admin''[[:space:]]*\)',
      'role in (''viewer'', ''admin'', ''uploader'')',
      'gi'
    );
    v_updated := regexp_replace(
      v_updated,
      'role[[:space:]]+in[[:space:]]*\([[:space:]]*''admin''[[:space:]]*,[[:space:]]*''viewer''[[:space:]]*\)',
      'role in (''admin'', ''viewer'', ''uploader'')',
      'gi'
    );
    IF v_updated <> v_definition THEN
      EXECUTE v_updated;
      v_count := v_count + 1;
    END IF;
  END LOOP;
  IF v_count < 10 THEN
    RAISE EXCEPTION 'Expected to update at least 10 report authorization functions; updated %', v_count;
  END IF;
END
$migration$;

-- The Product-wise current-snapshot RPC already uses these shared report/date checks.
-- Its existing read-only implementation and authenticated-only EXECUTE grants are retained.
