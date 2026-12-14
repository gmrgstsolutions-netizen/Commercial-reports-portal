-- ATOMIC COMBINED DISPATCH IMPORT
-- One authenticated RPC call for any combination of Cement, Clinker,
-- Packslip Details (Under Loading), and Trade/Non-Trade workbooks.
-- All helper calls and private source writes participate in this caller transaction.
-- STAGING-FIRST. Do not apply to production without separate explicit approval.

CREATE OR REPLACE FUNCTION public.save_combined_dispatch_import(p_batch jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'private'
AS $function$
DECLARE
  v_role text;
  v_today date := timezone('Asia/Kolkata', now())::date;
  v_from date;
  v_to date;
  v_item jsonb;
  v_dataset text;
  v_rows jsonb;
  v_file jsonb;
  v_sha text;
  v_existing text;
  v_result jsonb := '{}'::jsonb;
  v_saved integer;
  v_cement_item jsonb;
  v_trade_item jsonb;
  v_cement_count integer;
  v_trade_count integer;
  v_selected_count integer := 0;
BEGIN
  SELECT p.role INTO v_role
  FROM public.profiles p
  WHERE p.id = (SELECT auth.uid())
    AND p.is_active
    AND p.role IN ('admin', 'dispatch_uploader', 'uploader');

  IF v_role IS NULL THEN
    RAISE EXCEPTION 'Active dispatch uploader or administrator access required';
  END IF;

  IF jsonb_typeof(p_batch) IS DISTINCT FROM 'object'
     OR NOT (p_batch ?| ARRAY['cement','clinker','under_loading','trade_non_trade']) THEN
    RAISE EXCEPTION 'Select at least one supported dispatch workbook';
  END IF;

  -- Validate all selected datasets before invoking any writer. This also
  -- enforces the uploader's India-local date window for Cement, whose legacy
  -- standalone source-import RPC did not enforce it.
  FOREACH v_dataset IN ARRAY ARRAY['cement','clinker','under_loading','trade_non_trade'] LOOP
    v_item := p_batch->v_dataset;
    IF v_item IS NULL OR v_item = 'null'::jsonb THEN CONTINUE; END IF;
    v_selected_count := v_selected_count + 1;
    IF jsonb_typeof(v_item) IS DISTINCT FROM 'object'
       OR jsonb_typeof(v_item->'file') IS DISTINCT FROM 'object'
       OR jsonb_typeof(v_item->'rows') IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'Each selected dataset requires file metadata and a rows array';
    END IF;
    IF jsonb_array_length(v_item->'rows') NOT BETWEEN 1 AND 10000
       OR COALESCE((v_item->'file'->>'row_count')::integer,-1) <> jsonb_array_length(v_item->'rows') THEN
      RAISE EXCEPTION 'Selected workbook row count is invalid or exceeds 10,000 rows';
    END IF;
    v_rows := v_item->'rows';
    -- A missing date must never bypass the uploader window. Each dataset
    -- has its own mandatory reporting date; malformed date strings fail the
    -- jsonb_to_recordset cast and abort this entire transaction.
    IF v_dataset = 'cement'
       AND EXISTS (
         SELECT 1 FROM jsonb_to_recordset(v_rows) AS r(dispatch_date date)
         WHERE r.dispatch_date IS NULL
       ) THEN
      RAISE EXCEPTION 'Every Cement row requires a valid dispatch date';
    END IF;
    IF v_dataset = 'clinker'
       AND EXISTS (
         SELECT 1 FROM jsonb_to_recordset(v_rows) AS r(dispatch_date date)
         WHERE r.dispatch_date IS NULL
       ) THEN
      RAISE EXCEPTION 'Every Clinker row requires a valid shipped/dispatch date';
    END IF;
    IF v_dataset = 'under_loading'
       AND EXISTS (
         SELECT 1 FROM jsonb_to_recordset(v_rows) AS r(packslip_date date)
         WHERE r.packslip_date IS NULL
       ) THEN
      RAISE EXCEPTION 'Every Packslip Details row requires a valid Packslip Date';
    END IF;
    IF v_dataset = 'trade_non_trade'
       AND EXISTS (
         SELECT 1 FROM jsonb_to_recordset(v_rows) AS r(dispatch_date date)
         WHERE r.dispatch_date IS NULL
       ) THEN
      RAISE EXCEPTION 'Every Trade/Non-Trade row requires a valid dispatch date';
    END IF;

    IF v_dataset IN ('cement','clinker','trade_non_trade') AND EXISTS (
      SELECT upper(regexp_replace(btrim(replace(invoice_no,chr(160),' ')), '[[:space:]]+', '', 'g'))
      FROM jsonb_to_recordset(v_rows) AS r(invoice_no text)
      GROUP BY 1 HAVING count(*) > 1
    ) THEN
      RAISE EXCEPTION 'Duplicate normalized invoice numbers exist within the selected workbook';
    END IF;
    IF v_dataset = 'under_loading' AND EXISTS (
      SELECT upper(regexp_replace(btrim(replace(packslip_no,chr(160),' ')), '[[:space:]]+', '', 'g'))
      FROM jsonb_to_recordset(v_rows) AS r(packslip_no text)
      GROUP BY 1 HAVING count(*) > 1
    ) THEN
      RAISE EXCEPTION 'Duplicate normalized Packslip numbers exist within the selected workbook';
    END IF;

    IF v_role <> 'admin' AND EXISTS (
      SELECT 1
      FROM jsonb_to_recordset(v_rows) AS r(dispatch_date date, packslip_date date)
      WHERE COALESCE(r.dispatch_date,r.packslip_date) NOT BETWEEN v_today - 3 AND v_today
    ) THEN
      RAISE EXCEPTION 'Dispatch uploaders may upload only today and the previous 3 days';
    END IF;
  END LOOP;
  IF v_selected_count = 0 THEN
    RAISE EXCEPTION 'Select at least one dispatch workbook';
  END IF;

  -- When both workbooks are selected, require the same one-to-one invoice
  -- set as the established reconciliation workflow. Trade/Non-Trade may fill
  -- blank Cement operational fields only; it never changes Cement dates,
  -- product codes, quantities, or any nonblank Cement value.
  v_cement_item := p_batch->'cement';
  v_trade_item := p_batch->'trade_non_trade';
  IF v_cement_item IS NOT NULL AND v_cement_item <> 'null'::jsonb
     AND v_trade_item IS NOT NULL AND v_trade_item <> 'null'::jsonb THEN
    SELECT jsonb_array_length(v_cement_item->'rows'),
           jsonb_array_length(v_trade_item->'rows')
      INTO v_cement_count,v_trade_count;
    IF v_cement_count <> v_trade_count THEN
      RAISE EXCEPTION 'Cement and Trade/Non-Trade workbooks must contain the same invoice count for one-to-one reconciliation';
    END IF;
    IF EXISTS (
      SELECT 1
      FROM jsonb_array_elements(v_cement_item->'rows') AS c(value)
      LEFT JOIN jsonb_array_elements(v_trade_item->'rows') AS t(value)
        ON upper(regexp_replace(btrim(replace(c.value->>'invoice_no',chr(160),' ')), '[[:space:]]+', '', 'g')) = upper(regexp_replace(btrim(replace(t.value->>'invoice_no',chr(160),' ')), '[[:space:]]+', '', 'g'))
      WHERE t.value IS NULL
    ) THEN
      RAISE EXCEPTION 'Every Cement invoice must have one matching Trade/Non-Trade invoice';
    END IF;
    IF EXISTS (
      SELECT 1
      FROM jsonb_array_elements(v_trade_item->'rows') AS t(value)
      LEFT JOIN jsonb_array_elements(v_cement_item->'rows') AS c(value)
        ON upper(regexp_replace(btrim(replace(t.value->>'invoice_no',chr(160),' ')), '[[:space:]]+', '', 'g')) = upper(regexp_replace(btrim(replace(c.value->>'invoice_no',chr(160),' ')), '[[:space:]]+', '', 'g'))
      WHERE c.value IS NULL
    ) THEN
      RAISE EXCEPTION 'Every Trade/Non-Trade invoice must have one matching Cement invoice';
    END IF;
  END IF;

  -- Cement: the existing helper archives the original Cement source_payload
  -- and writes the legacy report-facing invoice table. Only mapped blank
  -- fields are supplemented from the matching Trade/Non-Trade row.
  v_item := p_batch->'cement';
  IF v_item IS NOT NULL AND v_item <> 'null'::jsonb THEN
    v_rows := v_item->'rows';
    IF v_trade_item IS NOT NULL AND v_trade_item <> 'null'::jsonb THEN
      SELECT jsonb_agg(
        c.value || jsonb_build_object(
          'customer_name',COALESCE(NULLIF(c.value->>'customer_name',''),NULLIF(t.value->>'customer_name','')),
          'warehouse',COALESCE(NULLIF(c.value->>'warehouse',''),NULLIF(t.value->>'warehouse','')),
          'sales_channel',COALESCE(NULLIF(c.value->>'sales_channel',''),NULLIF(t.value->>'sales_channel','')),
          'oa_no',COALESCE(NULLIF(c.value->>'oa_no',''),NULLIF(t.value->>'oa_no','')),
          'packslip_no',COALESCE(NULLIF(c.value->>'packslip_no',''),NULLIF(t.value->>'packslip_no','')),
          'vehicle_no',COALESCE(NULLIF(c.value->>'vehicle_no',''),NULLIF(t.value->>'vehicle_no','')),
          'state_name',COALESCE(NULLIF(c.value->>'state_name',''),NULLIF(t.value->>'state_name','')),
          'district_name',COALESCE(NULLIF(c.value->>'district_name',''),NULLIF(t.value->>'district_name','')),
          'transporter_code',COALESCE(NULLIF(c.value->>'transporter_code',''),NULLIF(t.value->>'transporter_code','')),
          'transporter_name',COALESCE(NULLIF(c.value->>'transporter_name',''),NULLIF(t.value->>'transporter_name',''))
        )
        ORDER BY (c.value->>'source_row_number')::integer
      ) INTO v_rows
      FROM jsonb_array_elements(v_item->'rows') AS c(value)
      JOIN jsonb_array_elements(v_trade_item->'rows') AS t(value)
        ON upper(regexp_replace(btrim(replace(c.value->>'invoice_no',chr(160),' ')), '[[:space:]]+', '', 'g')) = upper(regexp_replace(btrim(replace(t.value->>'invoice_no',chr(160),' ')), '[[:space:]]+', '', 'g'));
    END IF;
    v_result := v_result || jsonb_build_object(
      'cement', public.save_cement_dispatch_import(v_item->'file',v_rows)
    );
  END IF;

  -- Clinker: the existing helper validates CLN rows, date window, file hash,
  -- archives original rows, and upserts invoice records in this transaction.
  v_item := p_batch->'clinker';
  IF v_item IS NOT NULL AND v_item <> 'null'::jsonb THEN
    v_result := v_result || jsonb_build_object(
      'clinker', public.save_clinker_dispatch_import(v_item->'file',v_item->'rows')
    );
  END IF;

  -- Packslip Details: distinct from weighbridge pending/outside-gate records.
  v_item := p_batch->'under_loading';
  IF v_item IS NOT NULL AND v_item <> 'null'::jsonb THEN
    v_file := v_item->'file';
    v_rows := v_item->'rows';
    v_sha := lower(NULLIF(btrim(v_file->>'sha256'),''));
    IF NULLIF(btrim(v_file->>'file_name'),'') IS NULL
       OR NULLIF(btrim(v_file->>'sheet_name'),'') IS NULL
       OR v_sha !~ '^[0-9a-f]{64}$'
       OR jsonb_typeof(v_file->'headers') IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'Packslip Details filename, SHA-256, worksheet and headers are required';
    END IF;
    IF EXISTS (
      SELECT 1 FROM jsonb_to_recordset(v_rows) AS r(
        packslip_no text, packslip_date date, qty numeric,
        source_row_number integer, source_payload jsonb
      )
      WHERE NULLIF(btrim(r.packslip_no),'') IS NULL
         OR r.qty IS NULL OR r.qty <= 0
         OR r.source_row_number IS NULL OR r.source_row_number <= 0
         OR jsonb_typeof(r.source_payload) IS DISTINCT FROM 'object'
    ) THEN
      RAISE EXCEPTION 'Each Packslip row requires packslip number, positive quantity, source row number and original source payload';
    END IF;
    IF EXISTS (
      SELECT upper(regexp_replace(btrim(packslip_no),'[[:space:]]+','','g'))
      FROM jsonb_to_recordset(v_rows) AS r(packslip_no text)
      GROUP BY 1 HAVING count(*) > 1
    ) THEN
      RAISE EXCEPTION 'Duplicate Packslip numbers exist within the selected workbook';
    END IF;

    PERFORM pg_advisory_xact_lock(hashtext('dispatch_packslip_source_file:'||v_sha));
    SELECT source_key INTO v_existing
    FROM private.dispatch_under_loading_source_files WHERE source_key=v_sha;

    IF v_existing IS NOT NULL THEN
      v_result := v_result || jsonb_build_object('under_loading',jsonb_build_object(
        'duplicate_file',true,'source_key',v_existing,'saved_rows',0,
        'message','This exact Packslip Details workbook was already imported'
      ));
    ELSE
      SELECT min(packslip_date),max(packslip_date)
        INTO v_from,v_to
      FROM jsonb_to_recordset(v_rows) AS r(packslip_date date);
      INSERT INTO private.dispatch_under_loading_source_files(
        source_key,source_file_name,source_sheet_name,source_headers,row_count,
        period_from,period_to,total_qty,uploaded_by
      ) VALUES (
        v_sha,btrim(v_file->>'file_name'),btrim(v_file->>'sheet_name'),
        v_file->'headers',jsonb_array_length(v_rows),
        COALESCE(v_from,v_today),COALESCE(v_to,v_today),
        COALESCE((SELECT sum(qty) FROM jsonb_to_recordset(v_rows) AS r(qty numeric)),0),
        (SELECT auth.uid())
      );

      INSERT INTO private.dispatch_under_loading_source_rows(
        source_key,source_row_number,packslip_no,packslip_key,packslip_date,
        truck_no,qty,item_code,packslip_status,source_payload
      )
      SELECT v_sha,r.source_row_number,btrim(r.packslip_no),
        upper(regexp_replace(btrim(r.packslip_no),'[[:space:]]+','','g')),
        r.packslip_date,NULLIF(btrim(r.truck_no),''),r.qty,
        NULLIF(btrim(r.item_code),''),NULLIF(btrim(r.packslip_status),''),r.source_payload
      FROM jsonb_to_recordset(v_rows) AS r(
        source_row_number integer,packslip_no text,packslip_date date,
        truck_no text,qty numeric,item_code text,packslip_status text,source_payload jsonb
      );

      -- Snapshot replacement is transactional; prior source files and rows
      -- remain archived. A concurrent 30-minute upload serializes on this lock.
      PERFORM pg_advisory_xact_lock(hashtext('dispatch_packslip_current_snapshot'));
      DELETE FROM private.dispatch_under_loading_current;
      INSERT INTO private.dispatch_under_loading_current(
        packslip_key,packslip_no,packslip_date,truck_no,order_no,order_date,
        customer_code,customer_name,city,state_name,district_name,qty,item_code,
        carrier_code,carrier_name,packslip_status,source_key,source_row_number,source_payload
      )
      SELECT
        upper(regexp_replace(btrim(r.packslip_no),'[[:space:]]+','','g')),
        btrim(r.packslip_no),r.packslip_date,NULLIF(btrim(r.truck_no),''),
        NULLIF(btrim(r.order_no),''),r.order_date,NULLIF(btrim(r.customer_code),''),
        NULLIF(btrim(r.customer_name),''),NULLIF(btrim(r.city),''),
        NULLIF(btrim(r.state_name),''),NULLIF(btrim(r.district_name),''),r.qty,
        NULLIF(btrim(r.item_code),''),NULLIF(btrim(r.carrier_code),''),
        NULLIF(btrim(r.carrier_name),''),NULLIF(btrim(r.packslip_status),''),
        v_sha,r.source_row_number,r.source_payload
      FROM jsonb_to_recordset(v_rows) AS r(
        source_row_number integer,packslip_no text,packslip_date date,
        truck_no text,order_no text,order_date date,customer_code text,
        customer_name text,city text,state_name text,district_name text,
        qty numeric,item_code text,carrier_code text,carrier_name text,
        packslip_status text,source_payload jsonb
      );
      GET DIAGNOSTICS v_saved = ROW_COUNT;
      v_result := v_result || jsonb_build_object('under_loading',jsonb_build_object(
        'duplicate_file',false,'source_key',v_sha,'saved_rows',v_saved,
        'archived_source_rows',jsonb_array_length(v_rows),'snapshot_replaced',true
      ));
    END IF;
  END IF;

  -- Trade/Non-Trade: immutable supplementary archive only. It never writes
  -- Cement Qty or contributes an additional dispatch quantity.
  v_item := p_batch->'trade_non_trade';
  IF v_item IS NOT NULL AND v_item <> 'null'::jsonb THEN
    v_file := v_item->'file';
    v_rows := v_item->'rows';
    v_sha := lower(NULLIF(btrim(v_file->>'sha256'),''));
    IF NULLIF(btrim(v_file->>'file_name'),'') IS NULL
       OR NULLIF(btrim(v_file->>'sheet_name'),'') IS NULL
       OR v_sha !~ '^[0-9a-f]{64}$'
       OR jsonb_typeof(v_file->'headers') IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'Trade/Non-Trade filename, SHA-256, worksheet and headers are required';
    END IF;
    IF EXISTS (
      SELECT 1 FROM jsonb_to_recordset(v_rows) AS r(
        invoice_no text,source_row_number integer,source_payload jsonb
      )
      WHERE NULLIF(btrim(r.invoice_no),'') IS NULL
         OR r.source_row_number IS NULL OR r.source_row_number <= 0
         OR jsonb_typeof(r.source_payload) IS DISTINCT FROM 'object'
    ) THEN
      RAISE EXCEPTION 'Each Trade/Non-Trade row requires invoice number, source row number and original source payload';
    END IF;
    IF EXISTS (
      SELECT upper(regexp_replace(btrim(replace(invoice_no,chr(160),' ')), '[[:space:]]+', '', 'g'))
      FROM jsonb_to_recordset(v_rows) AS r(invoice_no text)
      GROUP BY 1 HAVING count(*) > 1
    ) THEN
      RAISE EXCEPTION 'Duplicate invoice numbers exist within the Trade/Non-Trade workbook';
    END IF;
    IF EXISTS (
      SELECT upper(regexp_replace(btrim(replace(invoice_no,chr(160),' ')), '[[:space:]]+', '', 'g'))
      FROM jsonb_to_recordset(v_rows) AS r(invoice_no text)
      GROUP BY 1 HAVING count(*) > 1
    ) THEN
      RAISE EXCEPTION 'Duplicate invoice numbers exist within the Trade/Non-Trade workbook';
    END IF;

    PERFORM pg_advisory_xact_lock(hashtext('dispatch_trade_source_file:'||v_sha));
    SELECT source_key INTO v_existing
    FROM private.dispatch_trade_source_files WHERE source_key=v_sha;
    IF v_existing IS NOT NULL THEN
      v_result := v_result || jsonb_build_object('trade_non_trade',jsonb_build_object(
        'duplicate_file',true,'source_key',v_existing,'saved_rows',0,
        'message','This exact Trade/Non-Trade workbook was already imported'
      ));
    ELSE
      SELECT min(dispatch_date),max(dispatch_date) INTO v_from,v_to
      FROM jsonb_to_recordset(v_rows) AS r(dispatch_date date);
      INSERT INTO private.dispatch_trade_source_files(
        source_key,source_file_name,source_sheet_name,source_headers,row_count,
        period_from,period_to,uploaded_by
      ) VALUES (
        v_sha,btrim(v_file->>'file_name'),btrim(v_file->>'sheet_name'),
        v_file->'headers',jsonb_array_length(v_rows),v_from,v_to,(SELECT auth.uid())
      );
      INSERT INTO private.dispatch_trade_source_rows(
        source_key,source_row_number,invoice_no,invoice_key,dispatch_date,qty,
        sales_channel,source_payload
      )
      SELECT v_sha,r.source_row_number,btrim(r.invoice_no),upper(regexp_replace(btrim(replace(r.invoice_no,chr(160),' ')), '[[:space:]]+', '', 'g')),
        r.dispatch_date,r.qty,NULLIF(btrim(r.sales_channel),''),r.source_payload
      FROM jsonb_to_recordset(v_rows) AS r(
        source_row_number integer,invoice_no text,dispatch_date date,
        qty numeric,sales_channel text,source_payload jsonb
      );
      GET DIAGNOSTICS v_saved = ROW_COUNT;
      v_result := v_result || jsonb_build_object('trade_non_trade',jsonb_build_object(
        'duplicate_file',false,'source_key',v_sha,'saved_rows',v_saved,
        'archived_source_rows',v_saved
      ));
    END IF;
  END IF;

  RETURN jsonb_build_object('success',true,'atomic',true,'datasets',v_result);
END
$function$;

REVOKE ALL ON FUNCTION public.save_combined_dispatch_import(jsonb) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.save_combined_dispatch_import(jsonb) TO authenticated;

COMMENT ON FUNCTION public.save_combined_dispatch_import(jsonb) IS
  'Single authenticated atomic transaction for selected dispatch source workbooks. Staging-first; includes Cement, Clinker, Packslip Details and Trade/Non-Trade.';
