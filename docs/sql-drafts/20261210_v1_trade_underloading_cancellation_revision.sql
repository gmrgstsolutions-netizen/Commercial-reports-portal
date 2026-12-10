/*
ANDHRA CEMENTS — V1 TRADE ENRICHMENT / UNDER LOADING / CANCELLATION REVISION DRAFT
Date: 2026-12-10
Target: Commercial-reports-portal feature branch
Status: REVIEW ONLY — NOT APPROVED / NOT EXECUTABLE / NOT APPLIED

SAFETY:
- This file belongs under docs/sql-drafts/, never supabase/migrations/.
- The first statement is a hard-stop. Executing this complete file must raise before DDL.
- References existing draft table names only; it is not standalone or production-ready.
- No grants, RLS, functions, triggers, imports, or changes to existing objects are included.
- Do not remove the guard without separate explicit approval.
*/

DO $draft_guard$
BEGIN
  RAISE EXCEPTION
    'STOP: V1 supplemental SQL is a review draft. It has not been approved for execution.';
END
$draft_guard$;

/*
===================== PROPOSED DDL — DO NOT EXECUTE =====================

PREREQUISITE:
The guarded base draft
docs/sql-drafts/20261210_v1_dispatch_storage_review_draft.sql
must first be reconciled and approved as a single canonical schema. In particular,
the base import batch table and row-audit table names must be finalized.

1. TRADE / NON-TRADE SOURCE ENRICHMENT

Store the supplementary workbook independently. Do not overwrite the authoritative
Cement row and do not add supplementary Qty to Cement Qty. Retain the entire source
row so future workbook columns are not lost.

CREATE TABLE private.v1_cement_trade_enrichment (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  normalized_invoice_no text NOT NULL,
  invoice_no text NOT NULL,
  dispatch_date date,
  item_code text,
  quantity_source numeric,
  invoice_amount numeric,
  sales_channel text,
  oa_no text,
  packslip_no text,
  transporter text,
  transporter_name text,
  warehouse text,
  district_name text,
  state_name text,
  source_payload jsonb NOT NULL,
  source_batch_id bigint REFERENCES private.v1_dispatch_import_batches(id),
  source_row_number integer NOT NULL CHECK (source_row_number > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX v1_cement_trade_enrichment_invoice_idx
  ON private.v1_cement_trade_enrichment(normalized_invoice_no);

CREATE INDEX v1_cement_trade_enrichment_date_idx
  ON private.v1_cement_trade_enrichment(dispatch_date);

No unique constraint is proposed until workbook reconciliation confirms one
supplementary row per normalized invoice. If multiple source rows per invoice are
legitimate, preserve them and define a stable line identity; do not collapse them.

Consolidated report rule:
- Start from the Cement source row set.
- Join supplementary rows only after their invoice key and cardinality are validated.
- Cement nonblank values always win.
- Supplementary values may fill only blank Cement values.
- Keep all supplementary-only fields (OA No, Packslip No, Transporter Name,
  District Name, State Name, Invoice Amount, etc.) available in the consolidated
  report/export.
- Cement Qty remains the only quantity used for Cement dispatch totals.
- Retain supplementary Qty for audit/reconciliation only.
- Duplicate or unmatched supplementary invoices are explicit validation failures,
  not silently dropped records.

2. UNDER LOADING DATE-SCOPED SNAPSHOTS

A committed upload replaces only the snapshot for its selected applicable date.
The upload must not delete rows belonging to any other date. Preserve source fields
and source payload per row.

CREATE TABLE private.v1_under_loading_snapshots (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  applicable_date date NOT NULL,
  source_batch_id bigint REFERENCES private.v1_dispatch_import_batches(id),
  source_row_count integer NOT NULL CHECK (source_row_count >= 0),
  submitted_by uuid,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  committed_at timestamptz,
  status text NOT NULL DEFAULT 'staged'
    CHECK (status IN ('staged','validated','committed','rejected','superseded')),
  UNIQUE (id, applicable_date)
);

CREATE TABLE private.v1_under_loading_rows (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  snapshot_id bigint NOT NULL,
  applicable_date date NOT NULL,
  state_name text,
  district_name text,
  packslip_no text,
  packslip_date date,
  truck_no text,
  order_no text,
  order_date date,
  customer_code text,
  customer_name text,
  city text,
  quantity_mt numeric,
  item_code text,
  carrier_code text,
  carrier_name text,
  packslip_status text,
  source_payload jsonb NOT NULL,
  source_row_number integer NOT NULL CHECK (source_row_number > 0),
  FOREIGN KEY (snapshot_id, applicable_date)
    REFERENCES private.v1_under_loading_snapshots(id, applicable_date)
    ON DELETE RESTRICT
);

CREATE INDEX v1_under_loading_rows_snapshot_idx
  ON private.v1_under_loading_rows(snapshot_id);

CREATE INDEX v1_under_loading_rows_date_idx
  ON private.v1_under_loading_rows(applicable_date);

CREATE INDEX v1_under_loading_rows_packslip_idx
  ON private.v1_under_loading_rows(applicable_date, packslip_no);

CREATE INDEX v1_under_loading_rows_truck_idx
  ON private.v1_under_loading_rows(applicable_date, truck_no);

Commit behavior to implement in a later reviewed RPC:
- Validate all rows and selected applicable date before commit.
- In one transaction, mark the previous committed snapshot for that same date
  superseded, insert the new snapshot and its rows, then mark the new snapshot
  committed. Any failure rolls back the entire replacement.
- Keep prior snapshot rows for audit; do not physically delete the old snapshot.
- Do not infer applicable_date from an arbitrary row field if the upload workflow
  explicitly supplies the snapshot date.
- Under Loading is operational status, not dispatch; exclude it from all dispatch
  quantities and Dispatch Share % denominators.

Completed-dispatch reconciliation:
- Primary candidate match: normalized Packslip No.
- Secondary verification: normalized Truck No.
- If packslip matches but truck conflicts, retain the Under Loading row and flag
  a mismatch for review.
- If packslip is blank or ambiguous, do not remove a row using truck-only matching
  unless a separately approved deterministic rule is established.
- A completed invoice may resolve an Under Loading row only after the match is
  unique and the audit trail records the reason and source invoice.

3. APPEND-ONLY CANCELLATION CORRECTIONS

The base draft's cancellation event tables preserve source events, but the contract
also requires authorized corrections/revocations without erasing history. Model
those as separate append-only decisions referencing the original event.

CREATE TABLE private.v1_dispatch_cancellation_event_actions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  cancellation_event_id bigint NOT NULL
    REFERENCES private.v1_dispatch_cancellation_events(id) ON DELETE RESTRICT,
  action text NOT NULL CHECK (action IN ('revoke','reinstate')),
  reason text NOT NULL,
  source_batch_id bigint REFERENCES private.v1_dispatch_import_batches(id),
  actor_profile_id uuid,
  recorded_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE private.v1_scrap_cancellation_event_actions (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  cancellation_event_id bigint NOT NULL
    REFERENCES private.v1_scrap_cancellation_events(id) ON DELETE RESTRICT,
  action text NOT NULL CHECK (action IN ('revoke','reinstate')),
  reason text NOT NULL,
  source_batch_id bigint REFERENCES private.v1_dispatch_import_batches(id),
  actor_profile_id uuid,
  recorded_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX v1_dispatch_cancel_actions_event_idx
  ON private.v1_dispatch_cancellation_event_actions(cancellation_event_id, recorded_at);

CREATE INDEX v1_scrap_cancel_actions_event_idx
  ON private.v1_scrap_cancellation_event_actions(cancellation_event_id, recorded_at);

Effective cancellation state must be computed from the ordered event/action history
using a deterministic policy. A later authorized action may revoke or reinstate an
event; neither the original event nor its prior actions are deleted. The eventual
RPC must enforce active admin profile and record actor/reason. This draft does not
choose whether reinstatement is permitted for every cancellation source; confirm
the business workflow before implementing it.

4. REQUIRED SECURITY AND FUNCTION WORK — NOT INCLUDED HERE

Before any live use, separately design and review:
- non-exposed private schema and PostgREST exposure configuration;
- RLS and table grants for every new table;
- narrow authenticated RPCs for staging, validation, commit, snapshot replacement,
  cancellation correction and reports;
- active profile checks using verified roles (admin/uploader/viewer);
- SECURITY DEFINER owner, pinned search_path, schema-qualified references and
  EXECUTE ACLs, including PUBLIC/anon denial;
- no direct browser table DML;
- regression tests for same-date snapshot replacement, preservation of other dates,
  failed atomic replacement, packslip/truck mismatch, cancellation revoke/reinstate,
  and report exclusion.

5. PRECISION AND SOURCE VALIDATION

The quantity and financial columns above intentionally use unconstrained numeric
in this review draft until source workbook precision is profiled. Do not silently
round or cast source values during staging. Keep raw source_payload for fidelity,
and finalize typed precision/scale only after profiling every historical workbook.

===================== END PROPOSED DDL — DO NOT EXECUTE =====================
*/
