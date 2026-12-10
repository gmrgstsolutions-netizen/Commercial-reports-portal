# V1 Consolidated Storage Schema — Review Specification

**Date:** 10 December 2026  
**Repository:** Commercial-reports-portal  
**Branch:** feature/legacy-dispatch-weighbridge-rebuild  
**Status:** Consolidated design specification only — not a migration and not approved for execution.

## 1. Safety and scope

This document reconciles the base dispatch storage draft with the Trade/Non-Trade, Under Loading and cancellation revision. It is the canonical V1 storage design reference for subsequent review.

It does not authorize:
- creating or altering Supabase tables, indexes, functions, triggers, grants, RLS policies or exposed schemas;
- importing historical or current workbooks;
- changing legacy RPCs or legacy tables;
- changing the old portal, APK or production deployment.

All proposed V1 objects belong in the private schema. No V1 base table is to be directly readable or writable by browser roles. A separately reviewed API/security implementation is required.

## 2. Canonical table inventory

| Area | Proposed object | Grain | Source/report date | Important rules |
|---|---|---|---|---|
| Import control | private.v1_import_batches | One import attempt/chunk | Source period metadata | Dataset includes all seven V1 source types; status and counts are server-controlled |
| Import audit | private.v1_import_row_audit | One source row per batch | Source row | Preserve raw JSON, original headers, row number, validation and outcome |
| Cement | private.v1_cement_dispatch_invoices | Candidate one invoice row | Dispatchdate | Cement values and Qty authoritative; MT |
| Trade enrichment | private.v1_cement_trade_enrichment | One supplementary source row | Dispatchdate | Separate source; fills Cement blanks only; supplementary Qty never adds to Cement totals |
| Clinker | private.v1_clinker_dispatch_invoices | Candidate one invoice row | InvoiceDate | Separate dataset; Shippeddate retained separately; MT |
| Scrap | private.v1_scrap_sales_lines | One source item line | InvoiceDate | Item-specific quantity; UOM unresolved; invoice Totalvalue counted once |
| Dispatch cancellation | private.v1_dispatch_cancellation_events | One cancellation source event | Invoicedate retained | Invoice-number-only match to Cement and Clinker independently |
| Dispatch cancellation actions | private.v1_dispatch_cancellation_event_actions | One correction/revoke/reinstate action | Recorded timestamp | Append-only; admin-only |
| Scrap cancellation | private.v1_scrap_cancellation_events | One cancellation source event | Source date retained | Invoice-number-only; affects all Scrap lines for invoice |
| Scrap cancellation actions | private.v1_scrap_cancellation_event_actions | One correction/revoke/reinstate action | Recorded timestamp | Append-only; admin-only |
| Under Loading snapshot | private.v1_under_loading_snapshots | One snapshot per upload/date version | Explicit applicable_date | Replacement is date-scoped; prior snapshots retained |
| Under Loading rows | private.v1_under_loading_rows | One source row per snapshot | applicable_date | Preserve all 15 fields and raw source row; Qty MT |

## 3. Canonical import envelope

The two earlier drafts used different batch table names and incomplete dataset enumerations. Replace those concepts with one canonical pair:

### private.v1_import_batches

Proposed fields:
- id, dataset_type, source_file_name, source_file_sha256;
- source_sheet_name, source_period_start, source_period_end;
- applicable_date for Under Loading;
- submitted_by, submitted_at, committed_at;
- status: staged, validating, validated, committed, rejected, superseded;
- source_row_count, inserted_count, updated_count, duplicate_skipped_count, rejected_count;
- validation_fingerprint, client_correlation_id, notes.

Allowed dataset_type values:
cement, cement_trade_enrichment, clinker, scrap, dispatch_cancellation, scrap_cancellation, under_loading_snapshot.

A large workbook may use parent/child chunk batches. The parent identifies the workbook attempt; each chunk is independently bounded and auditable. The commit contract must define whether all chunks publish atomically or whether a parent can be partially committed. Preferred rule: do not expose partial workbook totals; publish a parent only after all required chunks pass validation and the finalization transaction succeeds.

### private.v1_import_row_audit

One row per source row and batch:
- batch_id, source_dataset, source_row_number;
- source_key, normalized_invoice_no, normalized_item_code;
- row_sha256, outcome, target_record_id;
- source_payload JSONB, validation_messages JSONB, recorded_at.

Outcomes: staged, inserted, updated, duplicate_skipped, rejected, unmatched_cancellation. Preserve original source payload, including exact header spellings such as Scrap Warehosue. Do not make source row uniqueness assumptions beyond (batch_id, source_dataset, source_row_number).

All source tables reference this canonical batch table. Remove the inconsistent draft name private.v1_dispatch_import_batches from the design before implementation.

## 4. Source table field coverage

### 4.1 Cement

Retain the full agreed Cement source field set in typed columns where useful and always in source_payload:

Billtostatename, Billtostatecode, InvNo, Dispatchdate, customercode, customername, Warehouse, ItemCode, Qty, HSNcode, saleschannel, Ownregion, OWNGSTNO, Partyregion, PartyGSTNo, TaxableValue, CGST, SGST, IGST, UGST, TotalTax, TotalValue, Transporter, VehicleNo, Shippingstate, CGST14, SGST14, IGST28, CGST9, SGST9, IGST18, CGST2.5, SGST2.5, IGST5.

Typed canonical columns should use consistent snake_case names. Preserve all original fields in source_payload so new source columns are not lost. Qty is MT; retain source precision without rounding.

### 4.2 Trade / Non-Trade

Retain:
OANo, Dispatchdate, Invno, Itemcode, Qty, Invoiceamount, saleschannel, Packslipno, Transporter, TransporterName, warehouse, DistrictName, StateName.

Match to Cement by normalized invoice number alone. The join must be validated as one-to-one before using a flattened report row. If duplicates exist, block publication and retain source rows for resolution; do not arbitrarily pick one. Cement nonblank values always win. Supplementary-only columns remain visible. Supplementary Qty is reconciliation-only.

### 4.3 Clinker

Retain all 22 source fields:
Invoicetype, CompanyCode, OrderNo, InvoiceNo, InvoiceDate, ItemCode, Qty, psh_vehicleno, psh_carriercode, Warehouse, OU, Destinationname, Mandalname, Districtname, StateName, Shippeddate, destination, Mandalcode, Districtcode, Statecode, Customercode, Customername.

InvoiceDate is the report date. Shippeddate is separate. Qty is MT. Clinker remains independent from Cement even when invoice numbers overlap.

### 4.4 Scrap

Retain:
InvNo, InvoiceDate, ItemCode, CustomerCode, CustomerName, VehicleNo, DestinationName, MandalName, DistrictName, StateName, SalesChannel, Warehosue, Quantity, BasicValue, CGST, SGST, IGST, Tax, Totalvalue.

Keep source spelling Warehosue in raw payload. Quantity UOM is unresolved and material-specific. Do not aggregate quantities across different ItemCodes. BasicValue, CGST, SGST, IGST and Tax are line-grain amounts. Totalvalue is invoice-grain and must be validated as consistent across an invoice before counting once.

### 4.5 Cancellation sources

Dispatch cancellation source fields: InvoiceType, Invoicedate, Invoiceno. Normalize and match invoice number alone against both Cement and Clinker. Same invoice in both means both are cancelled. Retain unmatched cancellation events.

Scrap cancellation remains separate and matches invoice number alone, excluding all Scrap item lines for that invoice.

Correction actions are append-only revoke/reinstate records referencing the original cancellation event, with reason, actor and timestamp. Effective state is derived from the ordered event/action history; never delete the original event.

### 4.6 Under Loading

Retain all 15 fields:
Statename, Districtname, Packslipno, Packslipdate, Truckno, OrderNo, Orderdate, Customercode, Customername, City, Qty, itemcode, carriercode, Carriername, Packslipstatus.

Require an explicitly selected applicable_date. Qty is MT. One upload supersedes only the prior committed snapshot for that date. Old snapshots remain queryable for audit. Replacement must be atomic.

Completed-dispatch reconciliation uses Packslip No as primary match and Truck No as secondary verification. Conflicting or ambiguous matches remain visible and are not automatically removed.

## 5. Identity and uniqueness decisions

No unique constraints should be enabled until all 2023+ source workbooks have been checked.

| Dataset | Candidate identity | Current status |
|---|---|---|
| Cement | normalized invoice number | Live legacy data showed unique normalized invoice values, but full historical workbook validation is still required |
| Trade enrichment | normalized invoice number | User expects one row per invoice; validate all files and reject duplicate/unmatched matches |
| Clinker | normalized invoice number | Candidate only; validate source workbook |
| Scrap | normalized invoice + item code | Eight duplicate pairs were found in legacy audit; inspect original files and define line discriminator if legitimate |
| Cancellation events | normalized invoice number + source batch/row identity | Repeated source cancellation events should be idempotently handled while preserving batch audit |
| Under Loading rows | snapshot id + source row number | Retain repeated Packslip/Truck values if they occur in source; do not impose global uniqueness |

For invoice normalization, trim outer whitespace and uppercase; preserve internal punctuation and characters. Do not normalize by deleting hyphens, slashes or other internal characters unless source validation demonstrates a safe rule.

## 6. Report and aggregation invariants

- OD is selected canonical date.
- MTD is month start through selected date.
- YTD starts 1 April through selected date.
- Cement uses Dispatchdate.
- Clinker uses InvoiceDate, not Shippeddate.
- Scrap uses InvoiceDate.
- Under Loading is a snapshot, not dispatch quantity.
- Dispatch cancellation excludes matching Cement and Clinker invoice rows without deleting them.
- Scrap cancellation excludes all Scrap item rows for the invoice.
- Cement Qty is authoritative; Trade Qty is not additive.
- Preserve blank customer/geography groups, including GODOWN cases.
- Cement Dispatch Share % is only in its designated Cement comparison report and excludes Under Loading.
- Scrap quantity reports remain item-specific until UOM mappings are supplied.
- Scrap invoice Totalvalue is deduplicated to one validated invoice value before summation.
- Avoid one-to-many joins that multiply invoice quantities or financial values.

## 7. Key corrections made by this consolidation

1. Unified both drafts on private.v1_import_batches and private.v1_import_row_audit. The earlier supplemental draft referenced the base batch table name, while the base used a different dispatch-specific name.
2. Expanded the canonical dataset list to include Trade enrichment and Under Loading snapshots.
3. Clarified parent/child chunk behavior for large workbook imports; no partial totals should be exposed as a completed historical import.
4. Explicitly separated source-row grain, invoice grain and snapshot grain.
5. Reconciled cancellation correction actions with append-only event history.
6. Made uniqueness constraints conditional on historical source validation.
7. Kept all raw source columns/payloads so future fields are not lost.
8. Kept Scrap UOM mapping unresolved and deferred to the user's item-by-item instructions.

## 8. Implementation gates

Before any executable migration is prepared:
1. Obtain the original historical Cement, Trade/Non-Trade, Clinker, Scrap and cancellation workbooks.
2. Profile all source headers, dates, numeric precision, blank keys, repeated invoice/item rows and cross-file match cardinality.
3. Resolve the eight observed Scrap duplicate invoice/item pairs.
4. Confirm source payload size and chunk strategy using representative workbook sizes.
5. Review live schema exposure, grants, RLS, function ACLs, SECURITY DEFINER ownership/search_path and trigger dependencies.
6. Define and test server-side import and report RPCs against this canonical model.
7. Obtain explicit approval for a staging migration and test plan.

No schema changes, imports or deployment are included or authorized by this specification.
