/*
ANDHRA CEMENTS — V1 DISPATCH STORAGE MIGRATION (REVIEW DRAFT ONLY)
Date: 2026-12-10
Target repository: Commercial-reports-portal
Status: NOT APPROVED / NOT EXECUTABLE / NOT APPLIED

SAFETY:
- This file is deliberately stored under docs/sql-drafts/, NOT supabase/migrations/.
- The first statement is a hard-stop guard. Running the complete file must fail before
  any proposed DDL can execute. Do not remove the guard without explicit approval.
- No existing table, function, trigger, policy, role, or production data is altered.
- This draft assumes the private schema already exists; it does not create or expose it.
- No grants, RLS policies, PostgREST exposure changes, report RPCs, or import routines
  are included. Those require a separate security and implementation review.

OPEN VALIDATION GATES BEFORE IMPLEMENTATION:
1. Reconcile historical source workbooks against live rows, including date ranges and
   all source columns; this draft does not authorize historical imports.
2. Cement: normalized invoice number is the current candidate business key. Confirm
   invoice uniqueness against every historical workbook before enforcing it.
3. Clinker: normalized invoice number is a candidate key only; confirm uniqueness
   against complete source workbooks before enforcing it.
4. Scrap: (normalized invoice number, normalized item code) is only a candidate key.
   The live audit found 8 duplicate pairs. Determine from original workbooks whether
   these are duplicate uploads or legitimate repeated lines. If legitimate, add a
   stable source-line discriminator before enforcing uniqueness.
5. Cancellation matching is invoice-number-only. Same invoice number in Cement and
   Clinker cancels both datasets. Scrap cancellation cancels every item row for that
   invoice. Unmatched cancellation events remain visible.
6. Scrap quantity is retained as supplied. Do not aggregate unlike material UOMs;
   no UOM mapping is defined here.

The schema below is a proposed shape for review, not a production-ready migration.
*/

DO $draft_guard$
BEGIN
  RAISE EXCEPTION
    'STOP: V1 dispatch SQL is a review draft under docs/sql-drafts. It has not been approved for execution.';
END
$draft_guard$;

/*
======================== PROPOSED DDL — DO NOT EXECUTE ========================

-- Import batch envelope. One batch represents one source workbook/import attempt.
CREATE TABLE private.v1_dispatch_import_batches (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  dataset_type text NOT NULL CHECK (dataset_type IN ('cement','clinker','scrap','dispatch_cancellation','scrap_cancellation')),
  source_file_name text NOT NULL,
  source_file_sha256 text,
  source_period_start date,
  source_period_end date,
  submitted_by uuid,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'staged'
    CHECK (status IN ('staged','validated','published','rejected','superseded')),
  source_row_count integer CHECK (source_row_count IS NULL OR source_row_count >= 0),
  accepted_row_count integer CHECK (accepted_row_count IS NULL OR accepted_row_count >= 0),
  rejected_row_count integer CHECK (rejected_row_count IS NULL OR rejected_row_count >= 0),
  notes text
);

-- Append-only per-source-row audit. Keep original payload for traceability, including
-- source spelling/case and the Scrap source header typo "Warehosue".
CREATE TABLE private.v1_dispatch_import_row_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  batch_id bigint NOT NULL REFERENCES private.v1_dispatch_import_batches(id),
  source_dataset text NOT NULL CHECK (source_dataset IN ('cement','clinker','scrap','dispatch_cancellation','scrap_cancellation')),
  source_row_number integer NOT NULL CHECK (source_row_number > 0),
  source_key text,
  normalized_invoice_no text,
  normalized_item_code text,
  row_sha256 text,
  outcome text NOT NULL CHECK (outcome IN ('staged','inserted','updated','duplicate_skipped','rejected','unmatched_cancellation')),
  target_record_id bigint,
  source_payload jsonb NOT NULL,
  validation_messages jsonb NOT NULL DEFAULT '[]'::jsonb,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (batch_id, source_dataset, source_row_number)
);
CREATE INDEX v1_dispatch_import_row_audit_invoice_idx
  ON private.v1_dispatch_import_row_audit (source_dataset, normalized_invoice_no);

-- Cement: Cement Dispatch workbook is authoritative for all populated values and Qty.
-- Trade/Non-Trade enrichment is represented in a separate, batch-audited staging flow;
-- it must fill blanks only and must never add/replace Qty. The full Cement source row
-- remains in source_payload so additional/unknown columns are not lost.
CREATE TABLE private.v1_cement_dispatch_invoices (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  normalized_invoice_no text NOT NULL,
  invoice_no text NOT NULL,
  dispatch_date date NOT NULL,
  customer_code text,
  customer_name text,
  warehouse text,
  item_code text,
  quantity_mt numeric(18,3),
  sales_channel text,
  own_region text,
  transporter text,
  vehicle_no text,
  bill_to_state_name text,
  bill_to_state_code text,
  shipping_state text,
  party_region text,
  own_gst_no text,
  party_gst_no text,
  hsn_code text,
  taxable_value numeric(18,2),
  cgst numeric(18,2),
  sgst numeric(18,2),
  igst numeric(18,2),
  ugst numeric(18,2),
  total_tax numeric(18,2),
  total_value numeric(18,2),
  cgst_14 numeric(18,2),
  sgst_14 numeric(18,2),
  igst_28 numeric(18,2),
  cgst_9 numeric(18,2),
  sgst_9 numeric(18,2),
  igst_18 numeric(18,2),
  cgst_2_5 numeric(18,2),
  sgst_2_5 numeric(18,2),
  igst_5 numeric(18,2),
  source_payload jsonb NOT NULL,
  source_batch_id bigint REFERENCES private.v1_dispatch_import_batches(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- Candidate unique key only after workbook-wide validation:
-- CREATE UNIQUE INDEX ... ON private.v1_cement_dispatch_invoices(normalized_invoice_no);
CREATE INDEX v1_cement_dispatch_date_idx
  ON private.v1_cement_dispatch_invoices(dispatch_date);
CREATE INDEX v1_cement_dispatch_item_date_idx
  ON private.v1_cement_dispatch_invoices(item_code, dispatch_date);
CREATE INDEX v1_cement_dispatch_state_date_idx
  ON private.v1_cement_dispatch_invoices(bill_to_state_name, dispatch_date);

-- Clinker is a separate dataset; InvoiceDate is canonical report date and Shippeddate
-- is retained independently. Do not merge Clinker into Cement even for invoice overlap.
CREATE TABLE private.v1_clinker_dispatch_invoices (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  normalized_invoice_no text NOT NULL,
  invoice_type text,
  company_code text,
  order_no text,
  invoice_no text NOT NULL,
  invoice_date date NOT NULL,
  item_code text,
  quantity_mt numeric(18,3),
  vehicle_no text,
  carrier_code text,
  warehouse text,
  operating_unit text,
  destination_name text,
  mandal_name text,
  district_name text,
  state_name text,
  shipped_date date,
  destination text,
  mandal_code text,
  district_code text,
  state_code text,
  customer_code text,
  customer_name text,
  source_payload jsonb NOT NULL,
  source_batch_id bigint REFERENCES private.v1_dispatch_import_batches(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- Candidate unique key only after workbook-wide validation:
-- CREATE UNIQUE INDEX ... ON private.v1_clinker_dispatch_invoices(normalized_invoice_no);
CREATE INDEX v1_clinker_dispatch_date_idx
  ON private.v1_clinker_dispatch_invoices(invoice_date);
CREATE INDEX v1_clinker_dispatch_item_date_idx
  ON private.v1_clinker_dispatch_invoices(item_code, invoice_date);
CREATE INDEX v1_clinker_dispatch_state_date_idx
  ON private.v1_clinker_dispatch_invoices(state_name, invoice_date);

-- Scrap remains line-oriented. Totalvalue is invoice-level and must be counted once
-- per invoice in financial reports, not once per item row. Quantity is not assumed MT.
CREATE TABLE private.v1_scrap_sales_lines (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  normalized_invoice_no text NOT NULL,
  normalized_item_code text NOT NULL,
  invoice_no text NOT NULL,
  invoice_date date NOT NULL,
  item_code text NOT NULL,
  customer_code text,
  customer_name text,
  vehicle_no text,
  destination_name text,
  mandal_name text,
  district_name text,
  state_name text,
  sales_channel text,
  warehouse text, -- source header is "Warehosue"; raw spelling retained in source_payload
  quantity numeric(18,3),
  basic_value numeric(18,2),
  cgst numeric(18,2),
  sgst numeric(18,2),
  igst numeric(18,2),
  tax numeric(18,2),
  invoice_total_value numeric(18,2),
  source_payload jsonb NOT NULL,
  source_batch_id bigint REFERENCES private.v1_dispatch_import_batches(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- DO NOT create the candidate unique index until the 8 observed duplicate pairs are
-- checked against original workbooks. Candidate:
-- CREATE UNIQUE INDEX ... ON private.v1_scrap_sales_lines(normalized_invoice_no, normalized_item_code);
CREATE INDEX v1_scrap_sales_date_idx
  ON private.v1_scrap_sales_lines(invoice_date);
CREATE INDEX v1_scrap_sales_item_date_idx
  ON private.v1_scrap_sales_lines(item_code, invoice_date);
CREATE INDEX v1_scrap_sales_state_date_idx
  ON private.v1_scrap_sales_lines(state_name, invoice_date);

-- Cancellation event history. Rows are retained even if no source invoice currently
-- matches. dataset_scope='cement_and_clinker' is invoice-number-only and applies to
-- both datasets independently; duplicate event handling is an importer decision.
CREATE TABLE private.v1_dispatch_cancellation_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  normalized_invoice_no text NOT NULL,
  invoice_no text NOT NULL,
  invoice_type text,
  invoice_date date,
  dataset_scope text NOT NULL DEFAULT 'cement_and_clinker'
    CHECK (dataset_scope = 'cement_and_clinker'),
  source_payload jsonb NOT NULL,
  source_batch_id bigint REFERENCES private.v1_dispatch_import_batches(id),
  match_status text NOT NULL DEFAULT 'pending'
    CHECK (match_status IN ('pending','matched_cement','matched_clinker','matched_both','unmatched')),
  recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX v1_dispatch_cancellation_invoice_idx
  ON private.v1_dispatch_cancellation_events(normalized_invoice_no);

-- Scrap cancellation is separate and excludes every Scrap item row for the invoice.
CREATE TABLE private.v1_scrap_cancellation_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  normalized_invoice_no text NOT NULL,
  invoice_no text NOT NULL,
  cancellation_date date,
  source_payload jsonb NOT NULL,
  source_batch_id bigint REFERENCES private.v1_dispatch_import_batches(id),
  match_status text NOT NULL DEFAULT 'pending'
    CHECK (match_status IN ('pending','matched','unmatched')),
  recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX v1_scrap_cancellation_invoice_idx
  ON private.v1_scrap_cancellation_events(normalized_invoice_no);

-- Proposed reporting semantics (to be implemented later in reviewed RPCs/views):
-- Cement/Clinker: exclude if any matching dispatch cancellation event exists.
-- Scrap: exclude all item lines if any matching Scrap cancellation event exists.
-- Cement/Clinker cancellation register: union matching source invoice rows and retain
-- unmatched cancellation events; include Dataset Type so same invoice in both datasets
-- appears twice when both datasets contain it.
-- Scrap cancellation register: include all original item rows plus cancellation event.
-- OD/MTD/YTD: report date is Cement dispatch_date, Clinker invoice_date, Scrap invoice_date;
-- financial-year start is 1 April. All quantity/value calculations use decimal types.
-- Cancellation history and source invoices are never physically deleted by cancellation.

-- Security deliberately omitted pending separate design:
-- - Confirm private schema API exposure settings and all function/table ACLs.
-- - Define least-privilege grants and RLS based on verified portal roles.
-- - No anon/authenticated direct DML on these private tables.
-- - Use narrowly scoped SECURITY DEFINER RPCs only after search_path, ownership,
--   authorization checks, and execute grants are reviewed.
-- - Keep all report RPCs separate from legacy report_saved_lines and legacy save RPCs.

======================== END PROPOSED DDL — DO NOT EXECUTE ========================
*/