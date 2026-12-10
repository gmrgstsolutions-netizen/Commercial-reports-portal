# Commercial Reports Portal — V1 additive backend implementation plan

**Status:** Design plan only. Not an executable migration and not approval to change the live Supabase project.

**Target:** `feature/legacy-dispatch-weighbridge-rebuild` in `gmrgstsolutions-netizen/Commercial-reports-portal`.

**Safety boundary:** The legacy portal, existing production tables/functions, existing Supabase data, APK, and current deployments remain untouched. This plan proposes new, versioned V1 objects only. No SQL, grants, policies, imports, or deployments are performed by this document.

## 1. Design objectives

1. Build a separate V1 source of truth for Cement Dispatch, Clinker Dispatch, Scrap Sales, their cancellation registers, and Under Loading snapshots.
2. Preserve every source column and source value. Store the original source row as JSONB as well as typed columns used for filtering and calculations.
3. Keep import history, corrections, and cancellations auditable. Never physically delete an invoice because it was cancelled.
4. Keep Cement, Clinker, and Scrap independent. Do not use legacy `private.report_saved_lines` as a V1 quantity source.
5. Make imports idempotent and corrections deterministic, with a preview/validation stage before committing.
6. Expose data only through authenticated, role-checked RPCs. No direct browser DML on V1 tables.
7. Preserve all historical data from 2023 onward where the source is available, but import only after reconciliation and approval.

## 2. Proposed private storage objects

All proposed tables live in the non-exposed `private` schema. Exact SQL types, indexes, constraints, and migration ordering are to be reviewed before any production migration.

### 2.1 Import control and audit

- `private.v1_import_batches`
  - Batch UUID, dataset code, original filename, file checksum, source row count, accepted/rejected counts, uploader profile ID, upload timestamp, status, validation summary, and commit timestamp.
  - Status lifecycle: previewed → validated → committed, or rejected/abandoned.
  - A checksum is an audit aid, not a substitute for row-level business-key validation.
- `private.v1_import_batch_rows`
  - Batch ID, source row number, normalized business key when available, row status, validation errors/warnings, raw source JSONB, and resulting source-row ID.
  - Retain rejected-row diagnostics so users can correct source workbooks.
- Every committed source record stores `source_batch_id`, `source_row_number`, `source_payload`, created/updated timestamps, and an audit actor where applicable.

### 2.2 Cement Dispatch

Proposed `private.v1_cement_dispatch` stores the full Cement workbook contract:

`Billtostatename, Billtostatecode, InvNo, Dispatchdate, customercode, customername, Warehouse, ItemCode, Qty, HSNcode, saleschannel, Ownregion, OWNGSTNO, Partyregion, PartyGSTNo, TaxableValue, CGST, SGST, IGST, UGST, TotalTax, TotalValue, Transporter, VehicleNo, Shippingstate, CGST14, SGST14, IGST28, CGST9, SGST9, IGST18, CGST2.5, SGST2.5, IGST5`.

- Keep the source's original values in `source_payload`; typed normalized columns support reports.
- Canonical report date is Cement `Dispatchdate`.
- Quantity is MT and retains source precision.
- Cement values are authoritative in the consolidated Cement + Trade/Non-Trade view.
- Proposed business key is normalized invoice number, consistent with the agreed one-row-per-invoice source assumption. Before enforcing uniqueness, run a historical duplicate and multi-line audit; do not silently discard legitimate rows.

### 2.3 Trade / Non-Trade enrichment

Proposed `private.v1_cement_trade_enrichment` stores the supplementary workbook fields:

`OANo, Dispatchdate, Invno, Itemcode, Qty, Invoiceamount, saleschannel, Packslipno, Transporter, TransporterName, warehouse, DistrictName, StateName`.

- Match `Invno` to Cement `InvNo` by trimmed, uppercase invoice number only.
- Never overwrite a nonblank Cement value.
- Fill only blank Cement fields; retain every Trade/Non-Trade-only field.
- Cement Qty remains authoritative. Trade/Non-Trade Qty is retained for audit and difference flags, never added to Cement totals.
- Unmatched rows and duplicate normalized invoice numbers are validation failures requiring review; do not silently omit them.
- If the live source is provided as one combined workbook with two sheets, preserve the sheet/dataset identity in batch metadata.

### 2.4 Clinker Dispatch

Proposed `private.v1_clinker_dispatch` stores all 22 source fields:

`Invoicetype, CompanyCode, OrderNo, InvoiceNo, InvoiceDate, ItemCode, Qty, psh_vehicleno, psh_carriercode, Warehouse, OU, Destinationname, Mandalname, Districtname, StateName, Shippeddate, destination, Mandalcode, Districtcode, Statecode, Customercode, Customername`.

- Canonical report date is `InvoiceDate`; `Shippeddate` remains a separate source date and must not drive OD/MTD/YTD.
- Quantity is MT with source precision.
- Clinker remains a separate dataset even where invoice numbers overlap Cement.
- Candidate natural key is normalized `InvoiceNo`, subject to a historical duplicate/multi-line audit before enforcing uniqueness. If legitimate multiple source rows per invoice exist, the key must include the stable line discriminator found in the workbook rather than dropping lines.
- Do not repurpose the existing Clinker upload RPC or reinterpret its legacy `invoice_date`/`dispatch_date` mapping.

### 2.5 Scrap Sales

Proposed `private.v1_scrap_sales` stores:

`InvNo, InvoiceDate, ItemCode, CustomerCode, CustomerName, VehicleNo, DestinationName, MandalName, DistrictName, StateName, SalesChannel, Warehosue, Quantity, BasicValue, CGST, SGST, IGST, Tax, Totalvalue`.

- Preserve the source spelling `Warehosue` in raw payload and map it to a clearly named normalized warehouse field without losing the original.
- Candidate row key is normalized invoice number + item code. Audit repeated invoice/item combinations before enforcing it; if repeated rows are legitimate, use a stable source-line identity.
- Keep Quantity specific to each material row. Do not combine quantities across item codes or assume a common UOM.
- Do not add Scrap UOM mappings until the user supplies item-by-item mappings.
- Treat `Totalvalue` as invoice-level: count it once per invoice in invoice-level totals, even when an invoice has multiple item rows. Validate whether repeated source rows carry identical invoice totals; flag conflicts.

### 2.6 Cancellation registers

Proposed objects:
- `private.v1_dispatch_cancellations` for Cement and Clinker cancellations.
- `private.v1_scrap_cancellations` for Scrap cancellations.

Rules:
- Dispatch cancellation source fields: `InvoiceType, Invoicedate, Invoiceno`; preserve raw source payload and cancellation batch/history.
- A dispatch cancellation matches invoice number alone and cancels matching rows in both Cement and Clinker, irrespective of InvoiceType. If the same number exists in both datasets, both are cancelled.
- Scrap cancellation matches invoice number alone and cancels every Scrap item row for that invoice.
- Duplicate cancellation inputs are idempotently skipped, but each committed batch remains auditable.
- Unmatched cancellations remain visible in the cancellation register with an unmatched status; never discard them.
- Cancellation is a status/filter relationship, not a destructive delete. Reports exclude cancelled source rows; cancellation registers retain the source invoice fields and match status.
- Do not infer that unmatched historical cancellation numbers are invalid; reconcile against the complete 2023+ source history.

### 2.7 Under Loading snapshots

Proposed `private.v1_under_loading_snapshots` and `private.v1_under_loading_rows`:
- Snapshot metadata includes applicable date, import batch, uploader, source row count, and commit timestamp.
- Preserve fields: `Statename, Districtname, Packslipno, Packslipdate, Truckno, OrderNo, Orderdate, Customercode, Customername, City, Qty, itemcode, carriercode, Carriername, Packslipstatus`.
- Quantity is MT; Packslipdate is retained as source date.
- A committed snapshot replaces only the snapshot for its explicitly selected applicable date; never wipe unrelated dates.
- Reconcile completed dispatch against Under Loading using Packslip No first and Truck No second. A mismatch is flagged for review; do not remove a row on a weak/ambiguous match.
- Under Loading is operational status only and is never included in Cement or Clinker dispatch totals.

## 3. V1 RPC boundary

Proposed public API wrappers (names are illustrative and must be checked against existing objects before migration):

### Import workflow
- `v1_prepare_import(dataset, rows, metadata)`: validate schema, required values, dates, numeric quantities, duplicate keys, and cross-file rules; store a preview batch only.
- `v1_commit_import(batch_id)`: commit only a validated batch, apply deterministic upsert/skip rules, write audit records, and return accepted/updated/skipped/rejected counts.
- `v1_get_import_batch(batch_id)`: return preview, validation errors, and commit result to an authorized user.
- `v1_list_import_batches(filters)`: show history to authorized roles.

A browser must not be able to mark its own batch as validated or write directly to source tables. Validation and commit decisions happen server-side. Large workbooks should be processed in bounded batches with explicit limits and resumable status, not one unbounded RPC payload.

### Report workflow
- Separate read-only V1 report RPCs for Cement, Clinker, Scrap, cancellations, and Under Loading.
- Date filters use canonical source dates; default report date behavior is a UI concern and must be explicit.
- OD = selected date; MTD = month start through selected date; YTD = 1 April through selected date.
- Cement and Clinker reports provide product/item, state, district, channel, transporter/carrier, customer, destination, warehouse/OA/packslip where available, and invoice detail.
- Scrap reports provide date, item, customer, state/district, channel, invoice, and financial measures. Quantities remain separated by item/UOM until mappings are approved.
- Dispatch Share % is shown only in its intended Cement comparison report, never Under Loading.
- Blank Cement customer fields (including GODOWN scenarios) are retained and represented explicitly rather than dropped.
- Report RPCs return stable typed result shapes and include cancellation status or exclude cancelled rows according to the report contract.

### Authorization and database security
- Only active authenticated profiles may call V1 APIs.
- Admin and uploader roles may prepare/commit imports; viewer may read reports; admin-only actions remain admin-only. Confirm role matrix against the live profile model before implementation.
- No anonymous access.
- No direct browser SELECT/INSERT/UPDATE/DELETE on V1 source tables.
- Use narrow function EXECUTE grants. Do not grant PUBLIC or `anon` access.
- Any SECURITY DEFINER wrapper must pin a safe `search_path`, schema-qualify object references, validate `auth.uid()` and active profile/role before touching data, and avoid dynamic SQL unless strictly necessary.
- Keep internal helpers private and non-callable by browser roles.
- Review owner, grants, RLS, PostgREST exposed schemas, function call chains, and service-role behavior as one security boundary. RLS is defense in depth, not a replacement for authorization checks.
- Do not change existing grants or existing function behavior as part of the V1 migration.

## 4. Historical import and reconciliation plan

No historical import is included in this design commit. Before the first import:

1. Inventory all available source workbooks from 2023 onward and record file hashes, sheets, date coverage, row counts, and source version.
2. Compare historical invoice keys and row counts against existing live datasets read-only. Existing legacy tables are comparison inputs only, not V1 totals.
3. Profile duplicate invoice numbers, duplicate invoice/item combinations, blank keys, invalid dates, quantity precision, and conflicting invoice-level Scrap totals.
4. Reconcile Cement to Trade/Non-Trade by invoice number; report missing and duplicate matches; verify Cement Qty remains authoritative.
5. Reconcile Clinker by InvoiceDate and separately retain Shippeddate.
6. Reconcile dispatch cancellations against both Cement and Clinker and Scrap cancellations against all Scrap item rows.
7. Verify Under Loading snapshots by applicable date and completed-dispatch matching.
8. Produce a signed-off reconciliation workbook: source rows, imported rows, updated rows, skipped duplicates, rejected rows, unmatched cancellations, and quantity/value control totals.
9. Obtain explicit approval before any production import or schema migration.

Never assume that existing table row counts equal workbook row counts or that all historical files are complete.

## 5. Acceptance tests required before release

### Import correctness
- Same workbook uploaded twice is idempotent.
- Corrected re-upload updates the same verified business key and leaves an audit trail.
- Duplicate invoice numbers and legitimate multi-line cases are handled according to the audited key, not guessed.
- All source columns survive round-trip export, including Trade-only enrichment fields and the source typo `Warehosue`.
- Blank/invalid invoice numbers, dates, item codes, and negative quantities are rejected with row-level reasons.
- Cement fields never get overwritten by Trade/Non-Trade; Cement Qty remains the sole Cement quantity.
- Clinker reports use InvoiceDate, not Shippeddate.
- Scrap invoice-level Totalvalue is counted once; quantities remain item-specific.

### Cancellation and snapshots
- One dispatch cancellation removes matching invoice rows from both Cement and Clinker report totals, including overlapping invoice numbers.
- One Scrap cancellation excludes all item rows for that invoice but retains the register and audit trail.
- Unmatched cancellations remain visible.
- Under Loading replaces only its selected date snapshot.
- A completed-dispatch match uses Packslip No first and Truck No second; ambiguous mismatches are not auto-deleted.
- Under Loading never contributes to dispatch totals.

### Authorization
- Unauthenticated and anon calls fail.
- Inactive profiles fail.
- Active viewer can read allowed reports but cannot import or administer.
- Active uploader can import permitted operational datasets but cannot administer master/security functions.
- Admin can perform admin-only actions.
- Direct table DML is denied to browser roles.
- SECURITY DEFINER wrappers reject missing/invalid profile context and do not expose private helpers.

### Reporting
- OD/MTD/YTD boundaries are tested across month ends and 1-Apr financial-year boundaries.
- Product labels and all sales channels are retained.
- Blank customer rows are retained.
- Cancellation filtering is applied consistently.
- Totals reconcile to source rows at MT precision; invoice-level financial totals are not multiplied by item count.

## 6. Delivery sequence and gates

1. **Design and source-key audit** — document only; identify any unresolved uniqueness questions.
2. **Migration draft** — additive SQL files on the feature branch, not applied to Supabase.
3. **Local/static validation** — inspect migration syntax, compare object names, and build portal.
4. **Security review** — verify grants, exposed schemas, active-profile checks, function ownership/search_path, and role matrix.
5. **Staging approval** — obtain explicit authorization before applying any migration to a non-production environment.
6. **Historical dry-run** — preview and reconcile all source files without committing.
7. **Production approval** — separately approve migration, imports, and deployment; these are distinct actions.
8. **Release** — deploy only the new portal after acceptance tests pass; keep the old portal and APK untouched.

## 7. Explicitly out of scope until separately approved

- Applying SQL or changing any Supabase object, privilege, RLS policy, or production setting.
- Uploading or modifying historical or live data.
- Changing existing legacy RPCs, tables, grants, or portal code.
- Deploying or changing DNS/URLs.
- Changing the APK.
- Guessing Scrap UOM mappings.
- Automatically resolving ambiguous invoice or line-item duplicates.


## 8. Read-only live key audit — 10-Dec-2026

A read-only query of the existing live tables was performed after this plan was committed. No data or schema was changed. These are observations about the current legacy tables, not proof that every historical workbook has the same characteristics.

| Existing table | Rows inspected | Key audit result |
|---|---:|---|
| `private.cement_dispatch_details` | 121,398 | 121,398 distinct normalized nonblank invoice numbers; no duplicate invoice numbers. 67 rows have blank legacy `line_key`. |
| `private.clinker_dispatch_invoices` | 7,770 | 7,770 distinct normalized nonblank invoice numbers; no duplicate invoice numbers. A single hash-like `source_key` is shared by 7,714 rows, so `source_key` is not a row key. |
| `private.scrap_sales` | 371 | 8 normalized invoice-number + item-code groups occur twice. All 8 pairs have exactly one distinct normalized business payload (including quantity and values); the observed differences are numeric formatting/scale, not business values. Existing `line_key` is unique across all 371 rows. |

### V1 implications

- Cement: normalized invoice number is supported as the current-table business key. The 67 blank legacy `line_key` values must not be used to reject or lose invoices.
- Clinker: normalized invoice number is supported as the current-table business key. Never use the repeated historical `source_key` as a unique key.
- Scrap: normalized invoice number + item code remains the appropriate candidate key for the observed data. The 8 duplicate pairs should be represented once in V1 source totals, while both source occurrences are recorded in import audit as duplicate/skipped rows. Do not delete or deduplicate the legacy table.
- Before a production historical import, compare the actual source workbooks to these findings and check for legitimate repeated same-item invoice lines. If such lines exist, identify a stable source line discriminator and revise the key before migration/import.
- The current-table counts observed in this audit are 121,398 Cement, 7,770 Clinker, and 371 Scrap. These are not import targets until reconciled against the complete 2023+ source files.


## 9. Feature-branch source call-path spot check — 10-Dec-2026

A targeted read-only inspection was made of the current feature-branch UI source while reviewing the independent Packer Cleaning security finding:

- `starter/andhra-cements-portal/src/main.jsx` (SHA `5739202229f252624aa3a98f8b0d8187b5a10eb4`): no literal reference to `pp_auto_packer_cleaning_adjustments`, `sync_auto_packer_cleaning_for_date`, or `run_auto_packer_cleaning_sync` was found.
- `starter/andhra-cements-portal/src/PackingPlantConnected.jsx` (SHA `3febe3c671892da8df9fde23f733dfb2eb60ec5d`): no literal reference to those database object names was found.
- `starter/andhra-cements-portal/src/PackingPlantRegistersConnected.jsx` (SHA `cb630fc0cf750af2e55e0938fc4c6f4eddecba29`): no literal reference to those database object names was found.
- `starter/andhra-cements-portal/src/PackingPlantReportsConnected.jsx` (SHA `5be3bb048c88509bc716bc40dda82e909c5dd3a3`): contains Packer Cleaning report reconciliation and display logic, including treatment of automatically generated cleaning rows, but no literal reference to those database object names was found.

**Limit:** This is a targeted spot check of four UI files, not a repository-wide dependency proof. Indirect RPC wrappers, dynamically constructed function names, SQL-side callers, and other source files have not yet been ruled out. Therefore it does not establish that the database maintenance functions are unused. Do not revoke EXECUTE or change the public adjustment table based on this spot check alone.

**Next security gate:** Complete a repository-wide search of every feature-branch source file for the adjustment table, both maintenance function names, and all Supabase RPC call sites; then trace the Packer Cleaning data flow from the running-hours save path through the report query. Only after that, prepare a separate, reviewed remediation proposal and regression test plan. No database permissions or rows were changed during this inspection.


## 10. Expanded Packer Cleaning dependency trace — 10-Dec-2026

The review was extended across the 14 application JSX modules in the feature-branch source tree. No literal reference to `pp_auto_packer_cleaning_adjustments`, `private.sync_auto_packer_cleaning_for_date`, `private.run_auto_packer_cleaning_sync`, or the `auto_packer_cleaning` identifier was found in the application modules. This does **not** mean the feature is unused: its dependency is trigger-driven.

### Confirmed runtime path

1. `PackingPlantConnected.jsx` writes directly to `public.pp_running_intervals` (upsert/delete) and `public.pp_stoppages` (delete/insert) when daily running hours are saved. It also reads those tables directly.
2. Migration `20261207130000_auto_packer_cleaning_recompute_triggers.sql` creates AFTER INSERT/UPDATE/DELETE triggers on `public.pp_running_intervals`, `public.pp_shifts`, `public.pp_stoppages`, and `public.pp_daily_stoppage_reasons`.
3. Those triggers call SECURITY DEFINER trigger functions in `private`, which call `private.run_auto_packer_cleaning_sync(date)` for the affected business date (and adjacent date for overnight dependencies).
4. The wrapper calls `private.sync_auto_packer_cleaning_for_date(date)` for the selected date and previous date. The sync function uses a transaction advisory lock, removes previously generated residual rows, restores saved original No-trucks rows from the adjustment table, deletes prior adjustment snapshots, recalculates shift-window cleaning, and writes generated daily Packer Cleaning rows plus adjusted No-trucks residuals.
5. The sync function inserts original stoppage snapshots into `public.pp_auto_packer_cleaning_adjustments` before deleting/replacing the covered source No-trucks rows. The adjustment table is therefore operationally required for lossless recomputation and restoration; it is not an unused audit table.
6. `PackingPlantReportsConnected.jsx` reads generated `pp_daily_stoppage_reasons` rows and the daily stoppage report RPC. It displays auto-generated Packer Cleaning rows against their originating shift date, while avoiding duplicate insertion of the same cleaning row into the report detail. The report RPC also includes cleaning in the adjusted stoppage timeline.
7. Manual daily stoppage reason insert/update/delete also writes `pp_daily_stoppage_reasons`, which is covered by the same recomputation trigger family.

### Security implications

- Do **not** drop, truncate, rename, or revoke the maintenance function's internal access to `public.pp_auto_packer_cleaning_adjustments`. That would break recomputation/restoration and could lose original No-trucks intervals.
- The browser modules do not directly reference the adjustment table or maintenance function names. The browser writes to the trigger-source tables; PostgreSQL triggers invoke the private SECURITY DEFINER chain.
- The prior live audit observed direct `anon` and `authenticated` table privileges and inherited PUBLIC EXECUTE on the two private maintenance functions. Those grants remain a security concern, but remediation must distinguish internal trigger execution from direct API exposure and must preserve the trigger chain.
- Because the functions are in the `private` schema, confirm the actual PostgREST exposed-schema configuration and direct RPC reachability before deciding whether browser roles can invoke them. A NULL `pgrst.db_schemas` setting alone does not prove exposure or non-exposure.
- The existing application uses direct PostgREST table writes for trigger-source tables. Do not change their policies/grants as part of this narrow remediation without reviewing the full active-user and role policy path; the current UI labels alone are not authorization.

### Recommended safe remediation sequence — proposal only

1. Confirm the Data API exposed schemas in Supabase project settings and test direct RPC reachability as anon/authenticated in a controlled environment.
2. Inspect exact EXECUTE grants and function ACLs for every private trigger/helper function, not only the two public-entry candidates.
3. Preserve trigger invocation and SECURITY DEFINER ownership. If direct browser execution is unnecessary, revoke only the browser-facing EXECUTE privilege that is proven reachable and unnecessary; retain the privileges required for trigger execution. Test trigger firing after the grant change before any release.
4. Evaluate `REVOKE ALL` on the adjustment table for `anon` and `authenticated` and enable RLS only after confirming the sync owner has required table privileges and that no application path reads/writes the table directly. Keep owner/service maintenance behavior working.
5. Add regression tests: create/update/delete a running interval; insert/update/delete a shift stoppage; insert/update/delete a manual daily reason; recompute a day twice (idempotence); recompute a C-shift crossing midnight; verify original No-trucks intervals restore exactly; verify generated cleaning and residual rows have no overlaps; verify report totals and detail remain consistent.
6. Apply no production changes until the above tests pass in a separately approved environment and the user separately approves the production migration.

**Scope note:** This is a source-code and migration-file trace, not a live runtime test. It does not prove current trigger installation state or actual PostgREST exposure. No Supabase operation, data mutation, permission change, migration, deployment, or APK change was performed.
