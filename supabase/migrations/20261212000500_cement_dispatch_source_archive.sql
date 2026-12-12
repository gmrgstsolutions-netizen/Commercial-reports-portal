-- CEMENT SOURCE ARCHIVE — additive, staging approval required.
-- Preserves the complete original workbook row per invoice and file.
-- Does not alter production or backfill existing dispatch records.
-- The migration must be reviewed and explicitly approved before staging application.

CREATE TABLE IF NOT EXISTS private.cement_dispatch_source_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_file_name text NOT NULL,
  source_file_sha256 text NOT NULL UNIQUE
    CHECK (source_file_sha256 ~ '^[0-9a-f]{64}$'),
  source_sheet_name text NOT NULL,
  source_headers jsonb NOT NULL
    CHECK (jsonb_typeof(source_headers) = 'array'),
  row_count integer NOT NULL CHECK (row_count BETWEEN 1 AND 10000),
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  uploaded_by uuid
);

CREATE TABLE IF NOT EXISTS private.cement_dispatch_source_rows (
  file_id uuid NOT NULL
    REFERENCES private.cement_dispatch_source_files(id) ON DELETE RESTRICT,
  invoice_no text NOT NULL,
  source_row_number integer NOT NULL CHECK (source_row_number > 0),
  dispatch_date date NOT NULL,
  source_payload jsonb NOT NULL
    CHECK (jsonb_typeof(source_payload) = 'object'),
  archived_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (file_id, invoice_no)
);

CREATE INDEX IF NOT EXISTS cement_dispatch_source_rows_invoice_idx
  ON private.cement_dispatch_source_rows (upper(btrim(invoice_no)));

CREATE INDEX IF NOT EXISTS cement_dispatch_source_rows_date_idx
  ON private.cement_dispatch_source_rows (dispatch_date);

ALTER TABLE private.cement_dispatch_source_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.cement_dispatch_source_rows ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON private.cement_dispatch_source_files FROM PUBLIC, anon, authenticated;
REVOKE ALL ON private.cement_dispatch_source_rows FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.save_cement_dispatch_import(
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
  v_existing uuid;
  v_file_id uuid;
  v_saved integer := 0;
  v_offset integer;
  v_batch jsonb;
  v_legacy_rows jsonb;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND is_active
      AND role IN ('admin', 'dispatch_uploader', 'uploader')
  ) THEN
    RAISE EXCEPTION 'Uploader or administrator access required';
  END IF;

  IF jsonb_typeof(p_file) IS DISTINCT FROM 'object'
     OR jsonb_typeof(p_rows) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Invalid Cement import payload';
  END IF;

  v_file_name := NULLIF(btrim(p_file->>'file_name'), '');
  v_sha := lower(NULLIF(btrim(p_file->>'sha256'), ''));
  v_sheet := NULLIF(btrim(p_file->>'sheet_name'), '');
  v_headers := p_file->'headers';
  v_count := jsonb_array_length(p_rows);

  IF v_file_name IS NULL OR v_sheet IS NULL
     OR v_sha IS NULL OR v_sha !~ '^[0-9a-f]{64}$'
     OR jsonb_typeof(v_headers) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Cement source file name, SHA-256, worksheet and headers are required';
  END IF;

  IF v_count NOT BETWEEN 1 AND 10000
     OR COALESCE((p_file->>'row_count')::integer, -1) <> v_count THEN
    RAISE EXCEPTION 'Cement import row count does not match the submitted rows or exceeds the 10,000-row import limit';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_to_recordset(p_rows) AS r(
      invoice_no text,
      dispatch_date date,
      product_code text,
      qty numeric,
      source_row_number integer,
      source_payload jsonb
    )
    WHERE NULLIF(btrim(r.invoice_no), '') IS NULL
       OR r.dispatch_date IS NULL
       OR NULLIF(btrim(r.product_code), '') IS NULL
       OR r.qty IS NULL OR r.qty <= 0
       OR r.source_row_number IS NULL OR r.source_row_number <= 0
       OR jsonb_typeof(r.source_payload) IS DISTINCT FROM 'object'
  ) THEN
    RAISE EXCEPTION 'Each Cement row requires invoice, dispatch date, item, positive quantity, source row number and full source payload';
  END IF;

  IF EXISTS (
    SELECT upper(btrim(invoice_no))
    FROM jsonb_to_recordset(p_rows) AS r(invoice_no text)
    GROUP BY upper(btrim(invoice_no))
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Duplicate invoice numbers exist within the Cement workbook';
  END IF;

  -- Serialize identical file submissions and make exact re-uploads idempotent.
  PERFORM pg_advisory_xact_lock(hashtext('cement_dispatch_source_file:' || v_sha));

  SELECT id INTO v_existing
  FROM private.cement_dispatch_source_files
  WHERE source_file_sha256 = v_sha;

  IF v_existing IS NOT NULL THEN
    RETURN jsonb_build_object(
      'duplicate_file', true,
      'file_id', v_existing,
      'saved_rows', 0,
      'message', 'This exact source workbook was already imported'
    );
  END IF;

  -- The legacy operational table remains the report-facing source.
  -- The wrapper adds complete source-row retention without changing that contract.
  SELECT jsonb_agg(jsonb_build_object(
    'invoice_no', r.invoice_no,
    'dispatch_date', r.dispatch_date,
    'customer_name', r.customer_name,
    'warehouse', r.warehouse,
    'product_code', r.product_code,
    'sales_channel', r.sales_channel,
    'oa_no', r.oa_no,
    'packslip_no', r.packslip_no,
    'vehicle_no', r.vehicle_no,
    'state_name', r.state_name,
    'district_name', r.district_name,
    'transporter_code', r.transporter_code,
    'transporter_name', r.transporter_name,
    'qty', r.qty,
    'invoice_amount', r.invoice_amount,
    'taxable_value', r.taxable_value,
    'igst', r.igst,
    'cgst', r.cgst,
    'sgst', r.sgst,
    'total_tax', r.total_tax,
    'total_value', r.total_value,
    'line_key', r.line_key
  ))
  INTO v_legacy_rows
  FROM jsonb_to_recordset(p_rows) AS r(
    invoice_no text,
    dispatch_date date,
    customer_name text,
    warehouse text,
    product_code text,
    sales_channel text,
    oa_no text,
    packslip_no text,
    vehicle_no text,
    state_name text,
    district_name text,
    transporter_code text,
    transporter_name text,
    qty numeric,
    invoice_amount numeric,
    taxable_value numeric,
    igst numeric,
    cgst numeric,
    sgst numeric,
    total_tax numeric,
    total_value numeric,
    line_key text
  );

  -- The existing operational RPC caps each call at 500 rows. Keep the
  -- complete source archive in one transaction while submitting report rows
  -- through bounded batches so a normal full workbook is not rejected.
  FOR v_offset IN 0..((v_count - 1) / 500) LOOP
    SELECT jsonb_agg(value ORDER BY ordinality)
      INTO v_batch
    FROM jsonb_array_elements(v_legacy_rows) WITH ORDINALITY AS batch(value, ordinality)
    WHERE ordinality > (v_offset * 500)
      AND ordinality <= ((v_offset + 1) * 500);

    v_saved := v_saved + public.save_cement_dispatch_details(v_batch);
  END LOOP;

  INSERT INTO private.cement_dispatch_source_files (
    source_file_name, source_file_sha256, source_sheet_name,
    source_headers, row_count, uploaded_by
  )
  VALUES (
    v_file_name, v_sha, v_sheet, v_headers, v_count, auth.uid()
  )
  RETURNING id INTO v_file_id;

  INSERT INTO private.cement_dispatch_source_rows (
    file_id, invoice_no, source_row_number, dispatch_date, source_payload
  )
  SELECT
    v_file_id,
    upper(btrim(r.invoice_no)),
    r.source_row_number,
    r.dispatch_date,
    r.source_payload
  FROM jsonb_to_recordset(p_rows) AS r(
    invoice_no text,
    dispatch_date date,
    source_row_number integer,
    source_payload jsonb
  );

  RETURN jsonb_build_object(
    'duplicate_file', false,
    'file_id', v_file_id,
    'saved_rows', v_saved,
    'archived_source_rows', v_count
  );
END
$function$;

REVOKE ALL ON FUNCTION public.save_cement_dispatch_import(jsonb, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.save_cement_dispatch_import(jsonb, jsonb) TO authenticated;

COMMENT ON TABLE private.cement_dispatch_source_files IS
  'Immutable provenance for original Cement dispatch workbooks; exact file SHA-256 prevents duplicate re-import.';
COMMENT ON TABLE private.cement_dispatch_source_rows IS
  'Immutable full original Cement workbook row JSON per invoice and source file; operational reports continue using cement_dispatch_details.';
