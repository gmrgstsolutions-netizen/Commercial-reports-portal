# Dispatch Upload Source-Fidelity Audit

**Reviewed:** 10 December 2026  
**Branch:** `feature/legacy-dispatch-weighbridge-rebuild`  
**Scope:** Static review of the current new-portal React upload components. No runtime upload was performed. No database or portal behavior was changed.

## Summary

The upload screens are not yet a single consistent V1 ingestion pipeline. Cement and Scrap still call legacy save RPCs; Clinker is preview/export only; cancellation uses the existing cancellation RPC; Cement + Trade/Non-Trade reconciliation produces an export but does not publish it. This is a material boundary for the new portal: do not describe the four datasets as fully migrated to V1 storage.

## Findings

### 1. Cement Dispatch — legacy write is lossy relative to the agreed source contract

File: `starter/andhra-cements-portal/src/CementDispatchUpload.jsx`

Observed:
- Reads the first worksheet only.
- Requires InvNo, Dispatchdate, ItemCode and Qty.
- Builds a restricted object and calls `save_cement_dispatch_details`.
- The payload omits many agreed source fields, including Billtostatename/code, Billtostatecode, HSNcode, Ownregion, OWNGSTNO, Partyregion, PartyGSTNo, CGST14/SGST14/IGST28, CGST9/SGST9/IGST18, CGST2.5/SGST2.5/IGST5 and any other source-only columns.
- OA number, packslip number and district are deliberately blank in the mapped payload.
- Duplicate invoice detection is workbook-local and uses uppercase invoice text, not a full historical identity audit.
- The component writes in batches through the existing legacy RPC; it does not persist the original complete source row.

Risk:
- The current new-portal Cement upload path cannot satisfy the agreed “retain all source fields” V1 contract by itself. It may continue to populate the legacy structure, but it must not be used as proof that the complete source workbook has been preserved in V1.

### 2. Cement + Trade/Non-Trade reconciliation — preview/export only

File: `starter/andhra-cements-portal/src/CementTradeReconciliation.jsx`

Observed:
- Reads both workbooks and matches invoice numbers.
- Checks duplicate invoice numbers and unmatched records.
- Builds a consolidated export with Cement headers plus Trade/Non-Trade-only columns.
- It does not save the consolidated rows to Supabase.

Risk:
- This is a useful reconciliation stage, but the enriched export is not yet the persisted V1 source of record. Cement remains the only legacy dataset write path.

### 3. Clinker Dispatch — safe preview/export boundary

File: `starter/andhra-cements-portal/src/ClinkerDispatchUpload.jsx`

Observed:
- Validates the full set of 22 required source fields.
- Keeps InvoiceDate and Shippeddate separate in the export.
- Explicitly disables database submission because the existing legacy RPC cannot retain the separate date fields.

Status:
- This is the correct safety posture until a V1 destination and reviewed import RPC exist.
- Current duplicate check blocks repeated invoice numbers in a workbook; this remains a candidate rule pending complete historical workbook validation.

### 4. Scrap Sales — legacy write and identity/financial caveats

File: `starter/andhra-cements-portal/src/ScrapSalesUpload.jsx`

Observed:
- Reads the expected Scrap fields, including either Warehouse or source typo Warehosue.
- Creates a candidate line key from normalized invoice number + item code.
- Skips repeated candidate keys within the workbook.
- Calls the existing `save_scrap_sales` RPC for accepted rows.
- The component sends invoice-level Totalvalue on every item row; the V1 report layer must not sum this value once per item row.
- The original full source row is not included in the submitted payload.

Risk:
- Do not treat the current candidate key as finalized until all repeated pairs in the source workbooks are classified.
- Existing save behavior must not be assumed to provide complete source payload/audit retention.
- Scrap quantities remain material-specific; do not aggregate different item codes or assume a common UOM.

### 5. Cancelled Invoices — legacy cancellation RPC

File: `starter/andhra-cements-portal/src/CancelledInvoicesUpload.jsx`

Observed:
- Reads InvoiceType, Invoicedate and Invoiceno.
- Skips duplicate invoice numbers in the selected workbook.
- Calls `save_cancelled_dispatch_invoices`.
- Reports matched/unmatched counts returned by the RPC.

Risk:
- The component relies on legacy RPC semantics and does not create the V1 append-only cancellation event/history records proposed in the V1 design.
- V1 acceptance must confirm invoice-number-only cancellation independently excludes Cement and Clinker matches and retains unmatched events.

## Recommended safe sequence

1. Keep current legacy paths unchanged while the V1 target remains unapproved.
2. Obtain and validate the original historical source workbooks using `V1_DISPATCH_HISTORICAL_WORKBOOK_VALIDATION.md`.
3. Review the exact legacy RPC definitions and table schemas against the fields actually sent by the React components; confirm what is persisted versus discarded.
4. Implement V1 staging and import audit in a separate, approved additive schema.
5. Implement one atomic batch-validation/publish RPC per dataset with explicit role checks, full raw payload retention, idempotency and audit outcomes.
6. Switch only the new portal's V1 upload screens after staging, security and report acceptance tests pass. Keep old portal/APK and legacy production paths unchanged.
7. Build and test with representative workbooks; only deploy after explicit approval.

## Non-actions

- No code was changed by this audit.
- No Supabase query or mutation was performed.
- No upload, historical backfill, migration, or deployment was performed.
- The old portal and APK were not accessed or changed.
