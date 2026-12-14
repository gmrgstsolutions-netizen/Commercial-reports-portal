-- CLINKER DISPATCH CLOUD IMPORT — staging-first migration.
-- Stores invoice rows, file provenance, and every original workbook row atomically.
-- The source_key is the workbook SHA-256 so weighbridge/report joins can resolve
-- all invoices from the imported source file consistently.

ALTER TABLE private.clinker_dispatch_source_files
  ADD COLUMN IF NOT EXISTS source_sheet_name text,
  ADD COLUMN IF NOT EXISTS source_headers jsonb;

CREATE TABLE IF NOT EXISTS private.clinker_dispatch_source_rows (
  source_key text NOT NULL
    REFERENCES private.clinker_dispatch_source_files(source_key) ON DELETE RESTRICT,
  invoice_no text NOT NULL,
  source_row_number integer NOT NULL CHECK (source_row_number > 0),
  source_payload jsonb NOT NULL
    CHECK (jsonb_typeof(source_payload) = 'object'),
  archived_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source_key, invoice_no),
  UNIQUE (source_key, source_row_number)
);

CREATE INDEX IF NOT EXISTS clinker_dispatch_source_rows_invoice_idx
  ON private.clinker_dispatch_source_rows (upper(btrim(invoice_no)));

ALTER TABLE private.clinker_dispatch_source_rows ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.clinker_dispatch_source_rows FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.save_clinker_dispatch_import(
  p_file jsonb,
  p_rows jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
DECLARE
  v_file_name text;
  v_sha text;
  v_sheet text;
  v_headers jsonb;
  v_count integer;
  v_existing text;
  v_period_from date;
  v_period_to date;
  v_total_qty numeric;
  v_saved integer := 0;
  v_archived integer := 0;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = (SELECT auth.uid())
      AND p.is_active
      AND p.role IN ('admin', 'dispatch_uploader', 'uploader')
  ) THEN
    RAISE EXCEPTION 'Dispatch uploader or administrator access required';
  END IF;

  IF jsonb_typeof(p_file) IS DISTINCT FROM 'object'
     OR jsonb_typeof(p_rows) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Invalid Clinker import payload';
  END IF;

  v_file_name := NULLIF(btrim(p_file->>'file_name'), '');
  v_sha := lower(NULLIF(btrim(p_file->>'sha256'), ''));
  v_sheet := NULLIF(btrim(p_file->>'sheet_name'), '');
  v_headers := p_file->'headers';
  v_count := jsonb_array_length(p_rows);

  IF v_file_name IS NULL OR v_sheet IS NULL
     OR v_sha IS NULL OR v_sha !~ '^[0-9a-f]{64}$'
     OR jsonb_typeof(v_headers) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Clinker source filename, SHA-256, worksheet and headers are required';
  END IF;

  IF v_count NOT BETWEEN 1 AND 10000
     OR COALESCE((p_file->>'row_count')::integer, -1) <> v_count THEN
    RAISE EXCEPTION 'Clinker row count does not match submitted rows or exceeds the 10,000-row limit';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_to_recordset(p_rows) AS r(
      invoice_no text,
      invoice_date date,
      dispatch_date date,
      product_code text,
      qty numeric,
      vehicle_no text,
      source_row_number integer,
      source_payload jsonb
    )
    WHERE length(COALESCE(btrim(r.invoice_no), '')) NOT BETWEEN 1 AND 100
       OR r.invoice_date IS NULL
       OR r.dispatch_date IS NULL
       OR upper(btrim(COALESCE(r.product_code, ''))) <> 'CLN'
       OR r.qty IS NULL OR r.qty <= 0
       OR length(COALESCE(btrim(r.vehicle_no), '')) = 0
       OR r.source_row_number IS NULL OR r.source_row_number <= 0
       OR jsonb_typeof(r.source_payload) IS DISTINCT FROM 'object'
  ) THEN
    RAISE EXCEPTION 'Each Clinker row requires invoice, both dates, CLN item, positive quantity, vehicle, row number and source payload';
  END IF;

  IF EXISTS (
    SELECT upper(btrim(invoice_no))
    FROM jsonb_to_recordset(p_rows) AS r(invoice_no text)
    GROUP BY upper(btrim(invoice_no))
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Duplicate invoice numbers exist within the Clinker workbook';
  END IF;

  SELECT min(dispatch_date), max(dispatch_date), sum(qty)
    INTO v_period_from, v_period_to, v_total_qty
  FROM jsonb_to_recordset(p_rows) AS r(dispatch_date date, qty numeric);

  IF v_period_from IS NULL OR v_period_to IS NULL THEN
    RAISE EXCEPTION 'Clinker dispatch dates are required';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_to_recordset(p_rows) AS r(dispatch_date date)
    WHERE r.dispatch_date < (timezone('Asia/Kolkata', now())::date - 3)
       OR r.dispatch_date > timezone('Asia/Kolkata', now())::date
  ) AND NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid()) AND p.role = 'admin' AND p.is_active
  ) THEN
    RAISE EXCEPTION 'Dispatch uploaders may upload only today and the previous 3 days';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('clinker_dispatch_source_file:' || v_sha));

  SELECT source_key INTO v_existing
  FROM private.clinker_dispatch_source_files
  WHERE source_key = v_sha;

  IF v_existing IS NOT NULL THEN
    RETURN jsonb_build_object(
      'duplicate_file', true,
      'source_key', v_existing,
      'saved_rows', 0,
      'archived_source_rows', 0,
      'message', 'This exact Clinker source workbook was already imported'
    );
  END IF;

  INSERT INTO private.clinker_dispatch_source_files (
    source_key, source_file_name, period_from, period_to,
    invoice_count, total_qty, completed_at, source_sheet_name, source_headers
  )
  VALUES (
    v_sha, v_file_name, v_period_from, v_period_to,
    v_count, v_total_qty, now(), v_sheet, v_headers
  );

  INSERT INTO private.clinker_dispatch_invoices (
    invoice_no, invoice_date, dispatch_date, product_code, qty, vehicle_no,
    source_key, customer_code, customer_name, invoice_type, company_code,
    order_no, transporter_code, warehouse, ou_code, destination_name,
    mandal_name, district_name, state_name, destination_code, mandal_code,
    district_code, state_code, source_file_name
  )
  SELECT
    upper(btrim(r.invoice_no)), r.invoice_date, r.dispatch_date, 'CLN',
    r.qty, upper(btrim(r.vehicle_no)), v_sha,
    NULLIF(btrim(r.customer_code), ''),
    NULLIF(btrim(r.customer_name), ''),
    NULLIF(btrim(r.invoice_type), ''),
    NULLIF(btrim(r.company_code), ''),
    NULLIF(btrim(r.order_no), ''),
    NULLIF(btrim(r.transporter_code), ''),
    NULLIF(btrim(r.warehouse), ''),
    NULLIF(btrim(r.ou_code), ''),
    NULLIF(btrim(r.destination_name), ''),
    NULLIF(btrim(r.mandal_name), ''),
    NULLIF(btrim(r.district_name), ''),
    NULLIF(btrim(r.state_name), ''),
    NULLIF(btrim(r.destination_code), ''),
    NULLIF(btrim(r.mandal_code), ''),
    NULLIF(btrim(r.district_code), ''),
    NULLIF(btrim(r.state_code), ''),
    v_file_name
  FROM jsonb_to_recordset(p_rows) AS r(
    invoice_no text, invoice_date date, dispatch_date date, qty numeric,
    vehicle_no text, customer_code text, customer_name text, invoice_type text,
    company_code text, order_no text, transporter_code text, warehouse text,
    ou_code text, destination_name text, mandal_name text, district_name text,
    state_name text, destination_code text, mandal_code text, district_code text,
    state_code text
  )
  ON CONFLICT (invoice_no) DO UPDATE SET
    invoice_date = EXCLUDED.invoice_date,
    dispatch_date = EXCLUDED.dispatch_date,
    product_code = EXCLUDED.product_code,
    qty = EXCLUDED.qty,
    vehicle_no = EXCLUDED.vehicle_no,
    source_key = EXCLUDED.source_key,
    customer_code = COALESCE(EXCLUDED.customer_code, private.clinker_dispatch_invoices.customer_code),
    customer_name = COALESCE(EXCLUDED.customer_name, private.clinker_dispatch_invoices.customer_name),
    invoice_type = COALESCE(EXCLUDED.invoice_type, private.clinker_dispatch_invoices.invoice_type),
    company_code = COALESCE(EXCLUDED.company_code, private.clinker_dispatch_invoices.company_code),
    order_no = COALESCE(EXCLUDED.order_no, private.clinker_dispatch_invoices.order_no),
    transporter_code = COALESCE(EXCLUDED.transporter_code, private.clinker_dispatch_invoices.transporter_code),
    warehouse = COALESCE(EXCLUDED.warehouse, private.clinker_dispatch_invoices.warehouse),
    ou_code = COALESCE(EXCLUDED.ou_code, private.clinker_dispatch_invoices.ou_code),
    destination_name = COALESCE(EXCLUDED.destination_name, private.clinker_dispatch_invoices.destination_name),
    mandal_name = COALESCE(EXCLUDED.mandal_name, private.clinker_dispatch_invoices.mandal_name),
    district_name = COALESCE(EXCLUDED.district_name, private.clinker_dispatch_invoices.district_name),
    state_name = COALESCE(EXCLUDED.state_name, private.clinker_dispatch_invoices.state_name),
    destination_code = COALESCE(EXCLUDED.destination_code, private.clinker_dispatch_invoices.destination_code),
    mandal_code = COALESCE(EXCLUDED.mandal_code, private.clinker_dispatch_invoices.mandal_code),
    district_code = COALESCE(EXCLUDED.district_code, private.clinker_dispatch_invoices.district_code),
    state_code = COALESCE(EXCLUDED.state_code, private.clinker_dispatch_invoices.state_code),
    source_file_name = EXCLUDED.source_file_name,
    imported_at = now();

  GET DIAGNOSTICS v_saved = ROW_COUNT;

  INSERT INTO private.clinker_dispatch_source_rows (
    source_key, invoice_no, source_row_number, source_payload
  )
  SELECT
    v_sha, upper(btrim(r.invoice_no)), r.source_row_number, r.source_payload
  FROM jsonb_to_recordset(p_rows) AS r(
    invoice_no text, source_row_number integer, source_payload jsonb
  );

  GET DIAGNOSTICS v_archived = ROW_COUNT;

  RETURN jsonb_build_object(
    'duplicate_file', false,
    'source_key', v_sha,
    'saved_rows', v_saved,
    'archived_source_rows', v_archived,
    'row_count', v_count,
    'period_from', v_period_from,
    'period_to', v_period_to,
    'total_qty', v_total_qty
  );
END
$function$;

REVOKE ALL ON FUNCTION public.save_clinker_dispatch_import(jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_clinker_dispatch_import(jsonb, jsonb) TO authenticated;

NOTIFY pgrst, 'reload schema';
