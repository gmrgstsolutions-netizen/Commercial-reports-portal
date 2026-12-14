-- DISPATCH PACKSLIP + TRADE/NON-TRADE SOURCE STORAGE
-- Additive schema only. Staging-first; does not alter legacy report tables.
-- Do not apply to production without separate explicit approval.

CREATE TABLE IF NOT EXISTS private.dispatch_under_loading_source_files (
  source_key text PRIMARY KEY CHECK (source_key ~ '^[0-9a-f]{64}$'),
  source_file_name text NOT NULL,
  source_sheet_name text NOT NULL,
  source_headers jsonb NOT NULL CHECK (jsonb_typeof(source_headers) = 'array'),
  row_count integer NOT NULL CHECK (row_count BETWEEN 1 AND 10000),
  period_from date NOT NULL,
  period_to date NOT NULL,
  total_qty numeric NOT NULL,
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  uploaded_by uuid
);

CREATE TABLE IF NOT EXISTS private.dispatch_under_loading_source_rows (
  source_key text NOT NULL REFERENCES private.dispatch_under_loading_source_files(source_key) ON DELETE RESTRICT,
  source_row_number integer NOT NULL CHECK (source_row_number > 0),
  packslip_no text NOT NULL,
  packslip_key text NOT NULL,
  packslip_date date,
  truck_no text,
  qty numeric NOT NULL CHECK (qty > 0),
  item_code text,
  packslip_status text,
  source_payload jsonb NOT NULL CHECK (jsonb_typeof(source_payload) = 'object'),
  archived_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source_key, source_row_number),
  UNIQUE (source_key, packslip_key)
);

-- This is a replaceable current snapshot, separate from weighbridge pending
-- and separate from completed Cement/Clinker dispatch invoices.
CREATE TABLE IF NOT EXISTS private.dispatch_under_loading_current (
  packslip_key text PRIMARY KEY,
  packslip_no text NOT NULL,
  packslip_date date,
  truck_no text,
  order_no text,
  order_date date,
  customer_code text,
  customer_name text,
  city text,
  state_name text,
  district_name text,
  qty numeric NOT NULL CHECK (qty > 0),
  item_code text,
  carrier_code text,
  carrier_name text,
  packslip_status text,
  source_key text NOT NULL REFERENCES private.dispatch_under_loading_source_files(source_key) ON DELETE RESTRICT,
  source_row_number integer NOT NULL,
  source_payload jsonb NOT NULL CHECK (jsonb_typeof(source_payload) = 'object'),
  uploaded_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS dispatch_under_loading_current_date_idx
  ON private.dispatch_under_loading_current(packslip_date);
CREATE INDEX IF NOT EXISTS dispatch_under_loading_current_truck_idx
  ON private.dispatch_under_loading_current(upper(regexp_replace(coalesce(truck_no,''), '[[:space:]-]+', '', 'g')));

CREATE TABLE IF NOT EXISTS private.dispatch_trade_source_files (
  source_key text PRIMARY KEY CHECK (source_key ~ '^[0-9a-f]{64}$'),
  source_file_name text NOT NULL,
  source_sheet_name text NOT NULL,
  source_headers jsonb NOT NULL CHECK (jsonb_typeof(source_headers) = 'array'),
  row_count integer NOT NULL CHECK (row_count BETWEEN 1 AND 10000),
  period_from date,
  period_to date,
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  uploaded_by uuid
);

-- Preserve every Trade/Non-Trade row and its provenance. Reconciliation is
-- keyed by normalized invoice number; it never contributes a second Qty.
CREATE TABLE IF NOT EXISTS private.dispatch_trade_source_rows (
  source_key text NOT NULL REFERENCES private.dispatch_trade_source_files(source_key) ON DELETE RESTRICT,
  source_row_number integer NOT NULL CHECK (source_row_number > 0),
  invoice_no text NOT NULL,
  invoice_key text NOT NULL,
  dispatch_date date,
  qty numeric,
  sales_channel text,
  source_payload jsonb NOT NULL CHECK (jsonb_typeof(source_payload) = 'object'),
  archived_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source_key, source_row_number)
);

CREATE INDEX IF NOT EXISTS dispatch_trade_source_rows_invoice_idx
  ON private.dispatch_trade_source_rows(invoice_key);
CREATE INDEX IF NOT EXISTS dispatch_trade_source_rows_date_idx
  ON private.dispatch_trade_source_rows(dispatch_date);

ALTER TABLE private.dispatch_under_loading_source_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.dispatch_under_loading_source_rows ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.dispatch_under_loading_current ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.dispatch_trade_source_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.dispatch_trade_source_rows ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON private.dispatch_under_loading_source_files FROM PUBLIC, anon, authenticated;
REVOKE ALL ON private.dispatch_under_loading_source_rows FROM PUBLIC, anon, authenticated;
REVOKE ALL ON private.dispatch_under_loading_current FROM PUBLIC, anon, authenticated;
REVOKE ALL ON private.dispatch_trade_source_files FROM PUBLIC, anon, authenticated;
REVOKE ALL ON private.dispatch_trade_source_rows FROM PUBLIC, anon, authenticated;

COMMENT ON TABLE private.dispatch_under_loading_current IS
  'Current Packslip Details under-loading snapshot. Not the weighbridge pending/outside-gate dataset.';
COMMENT ON TABLE private.dispatch_trade_source_rows IS
  'Immutable Trade/Non-Trade supplementary source rows; must not add or override Cement invoice quantity.';
