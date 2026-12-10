# V1 Historical Source Adoption and Reconciliation Runbook

**Date:** 10 December 2026  
**Branch:** `feature/legacy-dispatch-weighbridge-rebuild`  
**Status:** implementation runbook / review only; no database changes or imports authorized.

## 1. Objective

Make the historical records already present in Supabase available to the new Commercial Reports portal without copying, rewriting, or double-counting legacy records. Treat the existing database as a set of source datasets with distinct grains and date semantics. Build a read-only reconciliation layer first; only after review should any V1-owned snapshot or import be considered.

This runbook does not authorize:
- changing the old portal, APK, legacy RPCs, or existing production tables;
- creating or applying Supabase migrations, functions, policies, or grants;
- writing, backfilling, deleting, or updating production records;
- merging Cement, Clinker, Scrap, or saved-line records into one undifferentiated fact set;
- assuming that GitHub contains the original invoice workbooks unless exact files are located and inspected.

## 2. Confirmed historical inventory baseline

The 10-Dec-2026 read-only audit recorded:

| Existing source | Rows | Coverage / observation |
|---|---:|---|
| `private.cement_dispatch_details` | 121,382 | 12-Apr-2023 to 10-Dec-2026 |
| `private.report_saved_lines`, invoiced | 145,180 | 12-Apr-2023 to 10-Dec-2026; 145,180 distinct line keys |
| `private.report_saved_lines`, allocated | 319 | Allocation rows; not invoice facts |
| `private.clinker_dispatch_invoices` | 7,770 | 01-Apr-2026 to 23-Nov-2026 |
| `private.scrap_sales` | 371 | 25-May-2023 to 18-Nov-2026; 257 invoice numbers |
| `private.cancelled_dispatch_invoices` | 100 | 01-Apr-2026 to 09-Dec-2026 |

These are audit-time counts, not live guarantees. Re-run read-only counts and date bounds immediately before any reconciliation release and record the query timestamp. Do not infer missing days or completeness from min/max dates.

## 3. Source authority and separation

### 3.1 Cement dispatch

- Primary invoice source: `private.cement_dispatch_details`.
- Report date: Cement Dispatchdate.
- Quantity: Cement Qty in MT, preserving source precision.
- Trade/Non-Trade is enrichment only: match normalized invoice number, preserve every nonblank Cement value, fill only blank Cement fields, retain supplementary-only fields, and never add supplementary Qty to Cement totals.
- The read-only audit found no separate Trade/Non-Trade base table. The existing `get_trade_non_dispatches(p_month)` RPC must be inspected and its exact month scope, fields, and row grain verified before using it as enrichment input.

### 3.2 Combined saved invoice lines

- `private.report_saved_lines` is a separate legacy reporting source, not a safe substitute for the Cement invoice table.
- Audit found 145,180 invoiced rows, including CLN product records in years before the separate Clinker invoice table begins.
- It overlaps with Cement invoice references and is not automatically additive to Cement dispatch.
- The 319 allocated rows are operational allocation records and must not be counted as invoice dispatch.
- Retain source type, row identity, and provenance in all diagnostic outputs.

### 3.3 Clinker

- Separate source: `private.clinker_dispatch_invoices`.
- Canonical report date: InvoiceDate; Shippeddate remains a separate attribute.
- Quantity: MT.
- Separate Clinker invoice table starts 01-Apr-2026; earlier CLN product records exist in combined saved lines.
- Do not add combined saved-line CLN rows to the separate Clinker table without invoice-level reconciliation.
- Cement and Clinker may share invoice numbers. Dataset type must be part of the reconciliation identity.

### 3.4 Scrap

- Separate source: `private.scrap_sales`, 371 item rows over 257 invoice numbers.
- Grain is material line, not invoice.
- Preserve each item row; invoice-level Totalvalue must be counted once per invoice.
- Do not combine unlike material quantities or infer UOM.
- Keep the eight repeated invoice+item candidate groups found in the earlier audit as explicit review cases; do not assume they are duplicate uploads without original-row comparison.
- Wait for the user's item-by-item UOM mappings before applying any unit interpretation or conversion.

### 3.5 Dispatch cancellations

- Separate source: `private.cancelled_dispatch_invoices`.
- Retain every cancellation event even when it does not currently match a source invoice.
- Match invoice number independently against Cement and Clinker. A matching invoice number in both datasets cancels both.
- Prior audit found only 18 of 100 cancellation numbers matched current Cement details and none matched the separate Clinker table. This is not evidence that the other 82 are invalid; compare against combined saved-line history and retain unmatched entries for review.
- Cancellation must exclude report facts without deleting the underlying invoice source rows.

## 4. Reconciliation identity rules

Use these identities only for diagnostics until full historical data profiling confirms them:

| Dataset | Candidate identity | Additional safeguards |
|---|---|---|
| Cement | normalized invoice number | confirm one source row per invoice; retain raw invoice text |
| Clinker | normalized invoice number | dataset remains separate from Cement; confirm source uniqueness |
| Scrap | normalized invoice number + normalized item code | repeated groups require source-row comparison; stable line discriminator may be needed |
| Cancellation | normalized invoice number + source event identity | preserve repeated events and audit history; idempotent effective state |
| Saved lines | existing line_key | preserve legacy key; do not replace with invoice-only key |
| Under Loading | snapshot ID + source row number | replacement is scoped to selected applicable date |

Normalization means trim outer whitespace and uppercase only. Preserve punctuation and internal characters. Never silently discard colliding source rows.

## 5. Staged reconciliation sequence

### Stage A — read-only inventory snapshot

1. Record UTC timestamp, project reference, branch commit, and exact read-only query version.
2. Capture row counts, min/max report dates, null-key counts, numeric null counts, and candidate-key duplicate counts for each source independently.
3. Record source table names and date fields. Never combine table counts.
4. Capture aggregate quantities by month and source dataset using exact numeric database types.
5. Save results as a versioned audit artifact in the new portal repository; do not write results back to production tables.

Acceptance: counts and query definitions are reproducible, and every total is explicitly tied to a single source and date basis.

### Stage B — overlap matrix

Build a diagnostic-only matrix with these comparisons:

- Cement invoice numbers ↔ saved invoiced-line source references.
- Clinker invoice numbers ↔ saved invoiced-line source references.
- Cement invoice numbers ↔ Clinker invoice numbers.
- Cancellation invoice numbers ↔ Cement, Clinker, and saved invoiced-line references.
- Scrap invoice numbers ↔ Scrap cancellation events.

For each pair, report matched, left-only, right-only, and multiple-match counts. Export exception rows with source IDs and original invoice values. Do not union source facts or use overlap percentages to infer which source is authoritative.

Acceptance: every overlap has an explained source relationship or remains explicitly unresolved; no report totals are generated from the diagnostic union.

### Stage C — field and date fidelity

1. Compare source table columns with the approved field mapping.
2. Confirm canonical date field per dataset: Cement Dispatchdate, Clinker InvoiceDate, Scrap InvoiceDate, Under Loading applicable date.
3. Retain all secondary dates such as Clinker Shippeddate.
4. Check numeric precision and null handling without rounding.
5. Identify source fields unavailable in typed legacy columns. Do not claim those fields are preserved unless they are present in a verified raw payload or source file.
6. Inspect `get_trade_non_dispatches(p_month)` before treating it as a complete historical source.

Acceptance: every report field has a verified source and transformation rule; unsupported fields are labeled unavailable, not fabricated.

### Stage D — report reconciliation

Produce separate source-level monthly totals and exception reports:

- Cement: invoice count and MT by month, product, sales channel, state and district.
- Clinker: invoice count and MT by month, item, state and district.
- Scrap: invoice count, item-line count and financial totals by month; quantity grouped by ItemCode only.
- Cancellations: event count, matched Cement count, matched Clinker count, matched both count, unmatched count.
- Saved lines: count and quantity by legacy kind and product, clearly marked as a separate diagnostic source.

For Cement, reconcile report outputs to the Cement source only. For Clinker, reconcile to the Clinker source for the period where it exists; earlier CLN history remains separately identified pending a reviewed source-of-truth decision. Do not sum saved-line and invoice-table quantities.

Acceptance: OD/MTD/YTD results reconcile to the corresponding source dataset and approved date basis, with all exceptions visible.

### Stage E — V1 adoption decision

Only after Stages A–D are signed off:
1. Decide whether V1 reads legacy sources through read-only, reviewed RPCs or adopts a separately versioned V1 snapshot.
2. If a V1 snapshot is chosen, define an immutable extraction batch, source IDs, row counts, checksum/fingerprint, and row-level lineage.
3. Prove idempotency and rollback in a non-production environment.
4. Complete independent schema, RPC, RLS, grants, and role authorization review.
5. Obtain explicit approval before any production migration or import.
6. Keep old portal queries and legacy RPCs unchanged.

No V1 snapshot, migration, or import is part of this runbook.

## 6. Historical workbook status

The prior Library search located a packslip-detail workbook and an unrelated Packing Plant stoppage template, but did not locate the authoritative Cement, Trade/Non-Trade, Clinker, Scrap, or ReversedInvoice workbooks. Supabase history is available for database-level reconciliation, but missing original workbooks mean source-header completeness and original duplicate semantics cannot yet be independently proven.

If the original workbooks later become available, compare them against the existing database using filename, sheet, SHA-256, source row, and business keys. Never overwrite the database history merely because a workbook is supplied.

## 7. Release gates and prohibited shortcuts

- No report may add Cement invoice rows to combined saved invoice lines.
- No report may add separate Clinker rows to historical CLN saved lines without a reviewed overlap decision.
- No cancellation may delete source invoices.
- No Scrap invoice total may be multiplied by its item-line count.
- No unlike Scrap quantities may be combined.
- No duplicate may be silently removed based only on a candidate key.
- No browser client may query private tables directly.
- No new V1 import may call a legacy save RPC as a shortcut.
- No deployment or old-portal change is included in this work.

## 8. Next concrete implementation artifact

Build a read-only reconciliation report contract and portal diagnostics view that presents the Stage A–D outputs independently by dataset. Keep it feature-flagged/offline until a reviewed read-only data source is selected. This is the next implementation boundary; it does not require a schema migration or production write.


## 9. Additional read-only RPC contract findings (10-Dec-2026)

The following function definitions were inspected read-only in Supabase after this runbook was drafted. These observations are important because a function name alone does not prove that it returns raw source rows or is suitable for import reconciliation.

### `public.get_trade_non_dispatches(date)`

- Accepts one month date and returns JSON grouped by state and district, with DLR, DTR, GODOWN, INS, MSP and grand-total quantities.
- Its base is `private.report_saved_lines` with `kind='invoiced'`, report date in the selected month, and product codes excluding CLN/CLINKER.
- It excludes invoices present in `private.cancelled_dispatch_invoices`.
- It enriches state, district and sales channel from `private.cement_dispatch_details`, first by line_key and then by invoice number.
- It does **not** return raw Trade/Non-Trade source rows, OA No, Packslip No, transporter detail, full supplementary columns, or invoice-level match diagnostics.
- Therefore it is an aggregate report RPC, not a valid source for the user's invoice-by-invoice Cement enrichment. Do not use it to populate V1 Trade/Non-Trade fields.

### `public.get_month_wise_yearly_report(integer)`

- Reads `private.report_saved_lines` where `kind='invoiced'` for the financial year.
- Excludes rows whose source_ref matches `private.cancelled_dispatch_invoices`.
- Derives Cement product totals and CLN/CLINKER totals from that combined saved-line source.
- This is an existing legacy summary contract. Preserve it for the old portal; do not add separate Cement or Clinker table quantities on top of it.

### `private.clinker_customer_report_data(date)` via `public.get_clinker_customer_report(date)`

- The report's fact rows are `private.report_saved_lines` filtered to CLN/CLINKER, not a direct aggregation of `private.clinker_dispatch_invoices`.
- It uses the selected date for OD, month start for MTD, and April 1 financial-year start for YTD.
- It attempts customer enrichment from the separate Clinker table using invoice number, then vehicle/date/quantity matching fallbacks.
- It excludes rows matching `private.cancelled_dispatch_invoices`.
- The public wrapper enforces viewer date and report permission checks.
- This explains why separate Clinker invoice table coverage and legacy Clinker report coverage must be reconciled, not simply unioned. Keep this legacy report unchanged.

### `public.get_invoice_wise_report_v2(...)`

- Reads invoice rows from `private.cement_dispatch_details` and returns a paged Cement invoice detail result.
- Its current SQL definition does not filter cancelled invoice numbers in the count or row selection.
- Do not silently alter this legacy behavior as part of V1. A V1 report contract must explicitly define cancellation exclusion and cancellation-register visibility, then be tested independently.

These findings are function-definition inspections only; no function was invoked with user data and no production objects were changed.
