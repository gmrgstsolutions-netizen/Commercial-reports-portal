-- LOCAL / ISOLATED POSTGRESQL FIXTURE TESTS ONLY.
-- Never run this file against Production. It creates temporary tables and
-- performs test inserts solely to validate the source reconciliation rules.
-- It does not create or alter persistent database objects.

BEGIN;

CREATE TEMP TABLE fixture_cement_current (
  line_key text, invoice_no text, dispatch_date date, product_code text, qty numeric
) ON COMMIT DROP;
CREATE TEMP TABLE fixture_clinker_current (
  invoice_no text, dispatch_date date, qty numeric, vehicle_no text
) ON COMMIT DROP;
CREATE TEMP TABLE fixture_legacy (
  line_key text, source_ref text, report_date date, product_code text,
  qty numeric, truck text
) ON COMMIT DROP;
CREATE TEMP TABLE fixture_cancelled (invoice_no text) ON COMMIT DROP;
CREATE TEMP TABLE fixture_under_loading (
  uploaded_at timestamptz, packslip_key text, item_code text, qty numeric,
  packslip_status text
) ON COMMIT DROP;

INSERT INTO fixture_cement_current VALUES
 ('C-LINE-1','CEM-100','2026-04-01','OPC53B',10),
 ('C-LINE-2','CEM-200','2026-04-01','PPCB',20),
 ('C-LINE-3','CEM-CANCEL','2026-04-02','OPC53H',30);

INSERT INTO fixture_clinker_current VALUES
 ('CLK-100','2026-04-01',35.50,'AP01AB1234'),
 ('CLK-200','2026-04-02',36.00,'TS09XY9876');

INSERT INTO fixture_legacy VALUES
 ('C-LINE-1','CEM-100','2026-04-01','OPC53B',10,'AP01AA1111'), -- line-key match
 ('OLD-KEY','CEM-200','2026-04-01','PPCB',20,'AP01AA2222'),    -- invoice match
 ('OLD-KEY-3','CEM-300','2026-04-03','OPC53B',12,'AP01AA3333'),-- legacy-only
 ('OLD-KEY-4','CEM-CANCEL','2026-04-02','OPC53H',30,'AP01AA4444'), -- cancelled
 ('K-CLK-1','CLK-100','2026-04-01','CLN',35.50,'AP01-AB-1234'), -- clinker match
 ('K-CLK-2','CLK-200','2026-04-02','CLN',36.00,'TS09XY9876'),   -- clinker match
 ('K-CLK-3','CLK-300','2026-04-03','CLN',34.00,'KA05ZZ5555');   -- legacy-only

INSERT INTO fixture_cancelled VALUES ('CEM-CANCEL');

INSERT INTO fixture_under_loading VALUES
 ('2026-12-20 10:00:00+00','OLD-1','OPC53B',20,'Allocated'),
 ('2026-12-20 10:00:00+00','OLD-2','CLN',30,'Allocated'),
 ('2026-12-20 11:00:00+00','NEW-1','OPC53B',15,'Allocated'),
 ('2026-12-20 11:00:00+00','NEW-2','PPCH',25,'Allocated');

-- Test A: Cement current rows + unmatched legacy rows, with cancellation
-- exclusion. Expected: 3 rows / 42 MT (10 + 20 + 12).
DO $$
DECLARE actual_rows integer; actual_qty numeric;
BEGIN
  WITH canonical AS (
    SELECT d.dispatch_date report_date,upper(btrim(d.product_code)) product_code,d.qty
    FROM fixture_cement_current d
    WHERE upper(btrim(d.product_code)) NOT IN ('CLN','CLINKER')
      AND NOT EXISTS (SELECT 1 FROM fixture_cancelled c
        WHERE upper(btrim(c.invoice_no))=upper(btrim(d.invoice_no)))
    UNION ALL
    SELECT l.report_date,upper(btrim(l.product_code)),l.qty
    FROM fixture_legacy l
    WHERE upper(btrim(l.product_code)) NOT IN ('CLN','CLINKER')
      AND NOT EXISTS (SELECT 1 FROM fixture_cement_current d
        WHERE d.dispatch_date=l.report_date
          AND upper(btrim(d.product_code)) NOT IN ('CLN','CLINKER')
          AND nullif(l.line_key,'') IS NOT NULL AND d.line_key=l.line_key)
      AND NOT EXISTS (SELECT 1 FROM fixture_cement_current d
        WHERE d.dispatch_date=l.report_date
          AND upper(btrim(d.product_code)) NOT IN ('CLN','CLINKER')
          AND nullif(l.source_ref,'') IS NOT NULL
          AND upper(btrim(d.invoice_no))=upper(btrim(l.source_ref)))
      AND NOT EXISTS (SELECT 1 FROM fixture_cancelled c
        WHERE upper(btrim(c.invoice_no))=upper(btrim(coalesce(l.source_ref,''))))
  )
  SELECT count(*),sum(qty) INTO actual_rows,actual_qty FROM canonical;
  IF actual_rows<>3 OR actual_qty<>42 THEN
    RAISE EXCEPTION 'Cement hybrid test failed: rows %, qty %',actual_rows,actual_qty;
  END IF;
END $$;

-- Test B: Clinker current rows + legacy rows unmatched by date + quantity +
-- normalized truck. Expected: 3 rows / 105.50 MT (35.50 + 36 + 34).
DO $$
DECLARE actual_rows integer; actual_qty numeric;
BEGIN
  WITH canonical AS (
    SELECT d.dispatch_date report_date,d.qty
    FROM fixture_clinker_current d
    UNION ALL
    SELECT l.report_date,l.qty
    FROM fixture_legacy l
    WHERE upper(btrim(l.product_code)) IN ('CLN','CLINKER')
      AND NOT EXISTS (SELECT 1 FROM fixture_clinker_current d
        WHERE d.dispatch_date=l.report_date AND d.qty=l.qty
          AND regexp_replace(upper(coalesce(d.vehicle_no,'')),'[^A-Z0-9]','','g')
            =regexp_replace(upper(coalesce(l.truck,'')),'[^A-Z0-9]','','g'))
  )
  SELECT count(*),sum(qty) INTO actual_rows,actual_qty FROM canonical;
  IF actual_rows<>3 OR actual_qty<>105.50 THEN
    RAISE EXCEPTION 'Clinker hybrid test failed: rows %, qty %',actual_rows,actual_qty;
  END IF;
END $$;

-- Test C: Under-Loading must select only the newest uploaded file snapshot.
-- Expected: 2 rows / 40 MT, not the older file's 2 rows / 50 MT.
DO $$
DECLARE actual_rows integer; actual_qty numeric;
BEGIN
  WITH latest AS (SELECT max(uploaded_at) uploaded_at FROM fixture_under_loading)
  SELECT count(*),sum(qty) INTO actual_rows,actual_qty
  FROM fixture_under_loading u
  WHERE u.uploaded_at=(SELECT uploaded_at FROM latest)
    AND upper(btrim(u.packslip_status))='ALLOCATED';
  IF actual_rows<>2 OR actual_qty<>40 THEN
    RAISE EXCEPTION 'Under-Loading latest snapshot test failed: rows %, qty %',actual_rows,actual_qty;
  END IF;
END $$;


-- Test D: Legacy cement metadata enrichment must not cross dispatch dates or
-- source classes. Only the exact same-date cement row may be used.
DO $fixture$
DECLARE line_matches integer; invoice_matches integer;
BEGIN
  WITH legacy AS (
    SELECT DATE '2026-04-01' report_date,'C-LINE-1'::text line_key,
      'CEM-100'::text source_ref,'OPC53B'::text product_code
  ),
  current_rows AS (
    SELECT * FROM (VALUES
      ('C-LINE-1','CEM-100',DATE '2026-04-02','OPC53B'),
      ('C-LINE-1','CEM-100',DATE '2026-04-01','CLN'),
      ('C-LINE-1','CEM-100',DATE '2026-04-01','OPC53B')
    ) v(line_key,invoice_no,dispatch_date,product_code)
  )
  SELECT count(*) INTO line_matches
  FROM legacy l JOIN current_rows d
    ON d.line_key=l.line_key
   AND d.dispatch_date=l.report_date
   AND upper(btrim(d.product_code)) NOT IN ('CLN','CLINKER');

  WITH legacy AS (
    SELECT DATE '2026-04-01' report_date,'CEM-100'::text source_ref,
      'OPC53B'::text product_code
  ),
  current_rows AS (
    SELECT * FROM (VALUES
      ('CEM-100',DATE '2026-04-02','OPC53B'),
      ('CEM-100',DATE '2026-04-01','CLN'),
      ('CEM-100',DATE '2026-04-01','OPC53B')
    ) v(invoice_no,dispatch_date,product_code)
  )
  SELECT count(*) INTO invoice_matches
  FROM legacy l JOIN current_rows d
    ON upper(btrim(d.invoice_no))=upper(btrim(l.source_ref))
   AND d.dispatch_date=l.report_date
   AND upper(btrim(d.product_code)) NOT IN ('CLN','CLINKER');

  IF line_matches<>1 OR invoice_matches<>1 THEN
    RAISE EXCEPTION 'Cement metadata date/class test failed: line %, invoice %',
      line_matches,invoice_matches;
  END IF;
END $fixture$;

-- Test E: Trade legacy metadata trims and normalizes dimensions. Whitespace-only
-- state becomes UNMAPPED STATE, while padded district/channel values normalize.
DO $fixture$
DECLARE resolved_state text; resolved_district text; resolved_channel text;
BEGIN
  SELECT coalesce(nullif(upper(btrim(state_name)),''),'UNMAPPED STATE'),
         coalesce(nullif(upper(btrim(district_name)),''),'UNMAPPED DISTRICT'),
         coalesce(nullif(upper(btrim(sales_channel)),''),'UNMAPPED CHANNEL')
  INTO resolved_state,resolved_district,resolved_channel
  FROM (VALUES ('   '::text,' west '::text,' dlr '::text)) v(state_name,district_name,sales_channel);
  IF resolved_state<>'UNMAPPED STATE' OR resolved_district<>'WEST' OR resolved_channel<>'DLR' THEN
    RAISE EXCEPTION 'Trade dimension normalization test failed: %, %, %', resolved_state,resolved_district,resolved_channel;
  END IF;
END $fixture$;

ROLLBACK;
