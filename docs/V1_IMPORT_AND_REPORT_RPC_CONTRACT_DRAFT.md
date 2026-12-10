# V1 Import and Report RPC Contract — Draft

**Date:** 10 December 2026  
**Repository:** Commercial-reports-portal  
**Branch:** feature/legacy-dispatch-weighbridge-rebuild  
**Status:** API contract draft only. No RPCs have been created or deployed.

## 1. Purpose and boundaries

This contract defines the proposed browser-to-database API for the new V1 dispatch workflows. It is intended for implementation only after storage drafts are consolidated, source workbooks are validated, and a separate security review is approved.

The API must preserve source rows and import history; validate before publishing; make retries safe; return stable report results; enforce active-profile permissions on the server; and avoid direct browser access to private source tables.

It must not change legacy RPCs, legacy report behavior, the old portal, the APK, or existing production data.

## 2. Verified role model and permission matrix

The live profile model previously inspected contains active roles admin, uploader, and viewer. Do not introduce a new role name without an explicit role-model decision.

| Operation | Admin | Uploader | Viewer | Anonymous / inactive |
|---|---:|---:|---:|---:|
| Prepare / validate / commit import | Yes | Yes | No | No |
| Read permitted reports | Yes | As permitted | As permitted | No |
| Replace Under Loading snapshot | Yes | Yes | No | No |
| Correct/revoke cancellation | Yes | No | No | No |
| Manage master data / permissions | Yes | No | No | No |

Exact report visibility must follow existing portal permissions. Every RPC independently verifies auth.uid(), active profile state and required permission. Browser-supplied role values are never authoritative.

## 3. Import API

All names below are proposed versioned API names, not existing functions.

### 3.1 Prepare a batch

Proposed: public.v1_prepare_import(p_dataset text, p_metadata jsonb, p_rows jsonb)

Allowed datasets: cement, cement_trade_enrichment, clinker, scrap, dispatch_cancellation, scrap_cancellation, under_loading_snapshot.

Metadata includes original filename, checksum where available, source sheet, selected applicable date for Under Loading, and client correlation ID. Raw row objects preserve original headers and values.

Server behavior:
1. Check active admin/uploader profile.
2. Validate dataset, batch size and payload size.
3. Create staged batch and row-level audit entries.
4. Validate headers, required values, dates, numeric formats and source row numbers.
5. Detect candidate duplicates within the batch and against committed V1 records.
6. Run cross-file checks: Cement/Trade match, cancellation match status and Scrap invoice-total consistency.
7. Return row-level diagnostics. Do not publish business records.

The server recomputes validation; it never trusts a client-supplied validated flag or client-calculated totals.

### 3.2 Validate or refresh a batch

Proposed: public.v1_validate_import(p_batch_id bigint)

Re-run validation against staged payload and current committed data. A batch is commit-eligible only when the server marks it validated and the source fingerprint has not changed.

Hard errors block commit. Warnings remain visible and require acknowledgement where policy allows. Informational duplicate skips remain in audit.

### 3.3 Commit a batch

Proposed: public.v1_commit_import(p_batch_id bigint, p_acknowledged_warning_codes text[])

Requirements:
- Only a server-validated batch may commit.
- Commit is transactional and locks the batch against concurrent commits.
- Repeated calls for a committed batch return the original result without duplicating rows.
- Recheck keys and validation fingerprint at commit time.
- Record insert/update/skip/reject outcomes in row audit.
- Corrected re-uploads update the same verified business key and retain prior source versions in audit.
- A batch is never partially published. Large imports use bounded, resumable chunks with deterministic order, not one unbounded JSON payload.

Illustrative response:

    {
      "batch_id": 123,
      "status": "committed",
      "source_rows": 1000,
      "inserted": 900,
      "updated": 20,
      "duplicate_skipped": 75,
      "rejected": 5,
      "warnings": [],
      "committed_at": "timestamp"
    }

### 3.4 Batch status and audit

Proposed:
- public.v1_get_import_batch(p_batch_id bigint)
- public.v1_list_import_batches(p_filters jsonb)

Return batch metadata, counts, validation messages and paged row diagnostics. Enforce uploader/admin scope. Do not expose raw source payloads to unrelated users. Retention and pagination limits must be explicit.

## 4. Dataset-specific validation

### Cement
- Canonical report date is Dispatchdate.
- Quantity is MT and must not be rounded.
- Normalize invoice number by trimming outer whitespace and uppercasing; retain internal characters.
- One row per invoice remains a source assumption until historical workbook validation confirms it.
- Cement values and Qty are authoritative.

### Trade / Non-Trade enrichment
- Match by normalized invoice number alone.
- Never overwrite nonblank Cement values.
- Preserve supplementary-only fields.
- Supplementary Qty is retained for reconciliation but excluded from Cement totals.
- Duplicate or unmatched supplementary rows block commit until resolved.

### Clinker
- Canonical report date is InvoiceDate; Shippeddate is separate.
- Quantity is MT with source precision.
- Clinker remains separate from Cement; invoice overlap is valid.
- Invoice-only uniqueness awaits complete workbook validation.

### Scrap
- Preserve source header spelling Warehosue in raw payload.
- Do not assign UOM or combine quantities across ItemCodes.
- Candidate line identity is normalized invoice number + normalized item code, subject to workbook validation.
- Validate invoice-level Totalvalue consistency across lines. Count invoice Totalvalue once in invoice-level totals.

### Dispatch cancellation
- Normalize and match invoice number alone.
- Applies to both Cement and Clinker, irrespective of InvoiceType.
- Unmatched events remain visible.
- Cancellation never deletes source invoice rows.

### Scrap cancellation
- Separate register and workflow.
- One cancellation excludes every Scrap item line for that invoice.
- Does not affect Cement or Clinker.

### Under Loading
- Require explicitly selected applicable date.
- Validate all 15 source columns and MT quantity.
- New committed snapshot supersedes only the previous snapshot for the same date.
- Preserve prior snapshots.
- Match completed dispatch using Packslip No first and Truck No as secondary verification. Conflicts and ambiguous matches are flagged, never auto-removed.

## 5. Report API

Report RPCs are read-only. Use separate versioned report endpoints. Do not source V1 quantities from legacy private.report_saved_lines.

Proposed endpoints:
- public.v1_get_cement_dispatch_report(p_report_date date, p_filters jsonb)
- public.v1_get_clinker_dispatch_report(p_report_date date, p_filters jsonb)
- public.v1_get_scrap_sales_report(p_report_date date, p_filters jsonb)
- public.v1_get_dispatch_cancellation_register(p_filters jsonb)
- public.v1_get_scrap_cancellation_register(p_filters jsonb)
- public.v1_get_under_loading_snapshot(p_applicable_date date)

Date semantics:
- OD: selected canonical report date.
- MTD: month start through selected date.
- YTD: 1 April through selected date.
- Cement: Dispatchdate.
- Clinker: InvoiceDate, never Shippeddate.
- Scrap: InvoiceDate.
- Under Loading: date-specific operational snapshot, not dispatch-period total.

Common response envelope:

    {
      "report_key": "cement_dispatch",
      "dataset": "cement",
      "selected_date": "YYYY-MM-DD",
      "date_basis": "Dispatchdate",
      "financial_year_start": "YYYY-04-01",
      "uom": "MT",
      "filters_applied": {},
      "od": {"rows": [], "totals": {}},
      "mtd": {"rows": [], "totals": {}},
      "ytd": {"rows": [], "totals": {}},
      "generated_at": "timestamp"
    }

This is illustrative. Field names and numeric types must be stable for portal and Excel export.

### Cement report dimensions
Product/item, state, district, sales channel, transporter, customer, destination/warehouse, OA/packslip where enriched, and invoice detail. Preserve blank customer/geography values. Dispatch Share % appears only in its intended Cement comparison report and never includes Under Loading.

### Clinker report dimensions
Item, state, district, transporter/carrier, customer, destination, date and invoice detail. Keep separate from Cement.

### Scrap report dimensions
Date, item, customer, state, district, channel and invoice. Return quantities grouped by ItemCode, never as a mixed-material total. Sum Basic Value, CGST, SGST, IGST and Tax at line grain. Reduce invoice Totalvalue to one validated value per invoice before summation.

### Cancellation registers
Combined Cement + Clinker register includes Dataset Type and original dispatch fields. Same invoice number present in both datasets yields two affected rows. Scrap cancellation register remains separate and includes all cancelled item lines. Unmatched events remain visible.

## 6. Pagination, sorting and export

- Detail endpoints require bounded pagination with deterministic sort and stable cursor/key.
- Aggregate endpoints return server-computed totals, not browser sums over incomplete pages.
- Excel export uses the same filters, date basis, cancellation logic and result contract as on-screen reports.
- Large exports use an authorized asynchronous job or bounded server-side pagination.
- Empty customer/geography values remain in grouped totals.

## 7. Security contract

Before implementation, inspect current Supabase schema exposure, table grants, RLS, function ownership, default EXECUTE ACLs and call chains. Do not infer exposure from schema name alone.

Required controls:
- No anonymous access.
- No direct browser SELECT/INSERT/UPDATE/DELETE on V1 base tables.
- Active profile and exact permission check in every public RPC.
- Narrow EXECUTE grants to authenticated only where required.
- SECURITY DEFINER only when unavoidable, with pinned safe search_path, schema-qualified names and reviewed owner.
- Private helper functions not callable by browser roles.
- Do not rely on JWT user_metadata for authorization.
- Audit actor, action, batch, timestamp and reason for privileged corrections.

The existing Packer Cleaning adjustment table/function security issue is separate. Do not change it casually; trigger dependencies require independent regression testing.

## 8. Required tests

1. Anonymous, unauthenticated, inactive and viewer import attempts are rejected.
2. Active uploader/admin can stage and commit only permitted datasets.
3. Repeated commit is idempotent.
4. Concurrent commits cannot double-publish a batch.
5. Corrected re-upload updates verified key and preserves audit history.
6. Trade enrichment never overwrites populated Cement values or increases Qty.
7. Duplicate/unmatched supplementary rows block commit.
8. Clinker OD/MTD/YTD use InvoiceDate, not Shippeddate.
9. Dispatch cancellation suppresses matching Cement and Clinker invoices, including overlap.
10. Scrap cancellation suppresses every item row for its invoice only.
11. Scrap Totalvalue is counted once per invoice.
12. Scrap unlike ItemCode quantities are never combined.
13. Under Loading replacement affects one date only and is atomic.
14. Packslip/truck conflicts remain visible and are not auto-deleted.
15. Month-end and 1-Apr financial-year boundaries reconcile.
16. One-to-many joins do not multiply quantities or values.
17. Direct browser DML on private V1 tables is denied.
18. Old portal, legacy RPCs, APK and production datasets remain unchanged.

## 9. Open blockers

- Original historical Cement, Trade/Non-Trade, Clinker, Scrap and cancellation workbooks have not been located in the Library or attached to this conversation.
- Historical uniqueness and numeric precision remain unverified.
- Base and supplemental SQL drafts must be consolidated into one internally consistent schema before any migration proposal.
- Security implementation requires separate review, including the known Packer Cleaning dependency.
- No live schema changes, imports or deployment are authorized by this document.

**Conclusion:** This is a design artifact only. The next gate is source workbook validation and a single consolidated schema review, not applying SQL.
