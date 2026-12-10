# Historical Data Reconciliation — Read-only Audit

**Audit date:** 10-Dec-2026  
**Supabase project:** `arimgpcocnbuumwfxkmp`  
**Working branch:** `feature/legacy-dispatch-weighbridge-rebuild`

## Safety and scope

This audit used read-only database metadata and aggregate SQL queries. No production rows, tables, policies, functions, settings, old portal deployment, or APK were modified. This document is committed only to the isolated new-portal feature branch.

Do not query private-schema tables directly from the browser. Reuse existing authenticated RPCs after verifying their authorization and response contracts. Do not apply migrations or import files as part of this audit.

## Historical record inventory

| Dataset/table | Rows | Distinct business-key observation | Date coverage |
|---|---:|---|---|
| `private.cement_dispatch_details` | 121,382 | Invoice detail table | 12-Apr-2023 – 10-Dec-2026 |
| `private.report_saved_lines`, kind=invoiced | 145,180 | 145,180 distinct line_key values | 12-Apr-2023 – 10-Dec-2026 |
| `private.report_saved_lines`, kind=allocated | 319 | Allocation rows | Historical range in inventory query |
| `private.clinker_dispatch_invoices` | 7,770 | 7,770 distinct invoice numbers | 01-Apr-2026 – 23-Nov-2026 |
| `private.scrap_sales` | 371 | 257 invoice numbers; multiple item rows per invoice | 25-May-2023 – 18-Nov-2026 |
| `private.cancelled_dispatch_invoices` | 100 | 100 distinct invoice numbers | 01-Apr-2026 – 09-Dec-2026 |
| `private.weighbridge_completed` | 84,419 | 84,419 distinct line_key; 48,803 distinct Pass Nos. | 31-Mar-2026 – 10-Dec-2026 |
| `private.weighbridge_under_loading` | 27 | 27 distinct Pass Nos. | 06-Dec-2026 – 10-Dec-2026 |
| `private.weighbridge_outside_gate` | 12 | 12 distinct RF codes | 10-Dec-2026 |
| `public.packing_bag_usage_uploads` | 1,160 | 232 distinct usage dates | 01-Apr-2026 – 18-Nov-2026 |
| `public.packing_plant_historical_stoppage_reason_daily` | 7,007 | 1,259 distinct business dates | 02-May-2023 – 30-Nov-2026 |
| `public.packing_plant_historical_stoppage_summary_daily` | 214 | 214 distinct business dates | 01-Apr-2026 – 31-Oct-2026 |
| `public.pp_attendance` | 16,698 | 385 distinct business dates | 20-Nov-2025 – 09-Dec-2026 |

Counts are table rows, not necessarily unique invoices or completed trips. They are an inventory baseline, not a claim that every business day is populated.

## Dispatch historical coverage by calendar year

| Dataset | 2023 | 2024 | 2025 | 2026 |
|---|---:|---:|---:|---:|
| Cement dispatch details | 12,088 | 28,973 | 34,550 | 45,771 |
| Combined saved invoiced lines | 15,917 | 29,356 | 40,624 | 59,283 |
| Separate Clinker invoice table | — | — | — | 7,770 |
| Scrap item lines | 172 | 41 | 35 | 123 |

The combined saved-line history contains `CLN` product records from 2023, while the separate Clinker invoice table begins 01-Apr-2026. Preserve both sources until historical invoice-level reconciliation identifies the authoritative records and overlap. Never add both sources into totals without deduplication.

## Reconciliation exceptions requiring explicit handling

1. **Cement vs combined saved lines:** 101,876 distinct Cement invoice numbers matched `report_saved_lines.source_ref`. This is a partial overlap count, not a row-level equivalence check. The combined history contains more rows than Cement details.
2. **Clinker:** 1,731 distinct Clinker invoice numbers matched saved-line source references. There are 17 invoice numbers shared between the Cement and separate Clinker tables. Keep dataset type explicit during reconciliation.
3. **Cancellations:** 18 of 100 cancellation invoice numbers matched current Cement details; none matched the separate Clinker table. This does not establish that the remaining 82 are invalid. Match against combined historical sources and retain the cancellation register.
4. **Weighbridge completed:** the current table has 84,419 unique `line_key` values but only 48,803 distinct Pass Nos. Existing data therefore contains multiple rows for some Pass Nos. The user's desired Pass-No-only dedupe rule must not be applied to this table until the reason for repeated Pass Nos. is understood. Preserve the existing line_key-based backend contract during UI work.
5. **Scrap:** 371 item rows across 257 invoices confirms multi-line invoices. Preserve item-level rows and invoice-level values without multiplying invoice totals by item count. Do not sum unlike material UOMs.
6. **Trade/Non-Trade:** no separate Trade/Non-Trade base table was found in the table inventory. An existing `get_trade_non_dispatches(p_month)` RPC exists. Inspect its full SQL definition and result contract before building the invoice enrichment/import workflow.

## Existing import/report contracts to reuse

### Dispatch
- `save_cement_dispatch_details(p_rows)`
- `save_clinker_dispatch_details(p_rows)`
- `get_state_district_report(p_date)`
- `get_transporter_dispatch_report(p_date)`
- `get_under_loading_report(p_date)`
- `get_invoice_wise_report_v2(...)`
- `get_clinker_customer_report(p_date)`
- `get_trade_non_dispatches(p_month)`
- `get_month_wise_yearly_report(p_fy_start)`

### Weighbridge
- `save_weighbridge_completed(p_rows, p_source_file)`
- `replace_weighbridge_snapshot(p_kind, p_rows, p_source_file)`
- `get_weighbridge_report(p_date)`
- `get_weighbridge_product_summary(p_date)`
- `get_weighbridge_pending_report(p_date)`
- `get_weighbridge_outside_report(p_date)`
- `get_weighbridge_raw_material_report(...)`
- `get_weighbridge_transaction_report(p_date_from, p_date_to)`

The verified snapshot RPC supports only `under_loading` and `outside_gate`; completed uploads use the separate append/upsert RPC. Both require an authenticated active profile with an allowed role. Use RPCs, not direct writes to private tables.

## Implementation direction

1. Build new portal UI only on `feature/legacy-dispatch-weighbridge-rebuild`.
2. Keep existing report RPCs and report date behavior; do not alter calculations during the upload rebuild.
3. Implement file parsing as pure parse/validate steps; preview all selected files before any write.
4. Preserve user-approved rules: Cement is primary and Trade/Non-Trade only enriches missing columns; Clinker remains separate; Under Loading is a snapshot; cancellation is matched by invoice number; Scrap remains separate and multi-line.
5. Do not ship a parser or commit action where the workbook-to-RPC mapping or duplicate key conflicts with stored production data. Surface such cases as validation exceptions rather than silently dropping or overwriting records.
6. After code changes, run the frontend build and regression checks. Merge/deploy only after explicit review; do not deploy this feature branch automatically.

## Security observation

RLS was disabled at audit time on these checked tables: `private.report_saved_lines`, `private.cement_dispatch_details`, `private.cancelled_dispatch_invoices`, `private.scrap_sales`, `private.report_import_lines`, and `public.pp_auto_packer_cleaning_adjustments`. RLS was enabled on the checked Clinker invoice and three Weighbridge tables. No security settings were changed. Review policies and grants separately before any security remediation.


## Additional upload-schema and report-contract review (read-only)

### Cement workbook fields not represented in the current destination table

The existing `private.cement_dispatch_details` table and `save_cement_dispatch_details(p_rows)` RPC support invoice/date, product, quantity, amount, OA/packslip, sales channel, transporter, warehouse, district/state, customer name, vehicle, taxable value, IGST/CGST/SGST and total tax/value. They do **not** have dedicated columns for several source fields the user requires to be retained, including:
- CustomerCode
- Billtostatename and Billtostatecode as distinct fields from Shippingstate
- HSNcode
- OWNGSTNO, Partyregion and PartyGSTNo
- CGST14, SGST14, IGST28, CGST9, SGST9, IGST18, CGST2.5, SGST2.5, IGST5

Trade/Non-Trade enrichment fields OA No, Packslip No and District can map to existing columns, but the current Cement uploader does not perform that invoice-number-only enrichment. Do not claim that the current uploader preserves all source columns.

### Clinker date and field gap

The current Clinker uploader maps `Shippeddate` into `dispatch_date`, while the user explicitly requires `InvoiceDate` to drive report dates. The table stores both `invoice_date` and `dispatch_date`, but the current general dispatch summary RPC reads `private.report_saved_lines.report_date`, not the separate Clinker invoice table. The current `get_clinker_customer_report(p_date)` delegates to `private.clinker_customer_report_data(p_date)`; inspect that private function before changing the Clinker report date basis. Keep both source dates available; do not silently drop Shippeddate or change a shared RPC without a reviewed additive migration.

### Existing cancellation and Scrap save contracts

- `save_cancelled_dispatch_invoices(p_rows)` is admin-only and stores invoice number, invoice date and invoice type. Its current matched-count calculation checks combined saved invoiced lines; it does not visibly include the separate Clinker invoice table in that match calculation. User rule requires cancellation by invoice number across both Cement and Clinker, and the same invoice number in both datasets must cancel both.
- `save_scrap_sales(p_rows)` is admin-only and accepts the Scrap line fields supported by the existing table, including invoice/item/customer/vehicle/destination/mandal/district/state/sales channel/warehouse/quantity/basic value/GST/tax/total value. It upserts by `line_key`; the user-approved logical key is invoice number + item code. Confirm the current unique constraint and line-key construction before using it.
- Scrap table stores invoice-level `total_value` on every item line. Reports/exports must count invoice-level totals once per invoice, not sum the repeated amount once per line.

### Current feature implementation gaps

- Cement and Clinker upload components exist, but the Cement component does not enrich from Trade/Non-Trade and does not retain all source columns.
- Weighbridge reports exist, but no connected Weighbridge upload component is wired into the Uploads workspace.
- Scrap reports exist, but no connected Scrap upload component is wired into the Uploads workspace.
- No Cancelled Invoices upload/register UI is wired into the Uploads/Reports workspaces.
- Under Loading has a report, but no connected Under Loading snapshot uploader is wired into the Uploads workspace.
- The upload workspace is currently selected within the login report category; this should be consolidated so the new portal presents the user's requested one Uploads workspace and one Reports workspace, each with one flat selector.

### Safe next implementation boundary

Before upload writes are enabled for Cement enrichment or Clinker date correction, prepare a versioned additive data contract that preserves the existing tables and RPCs for the old portal. Prefer new versioned RPCs and/or new portal-owned tables/views with explicit provenance, rather than changing existing RPC behavior in place. The new portal can then read historical sources through approved read-only report RPCs and write new imports through versioned contracts. No database changes were made during this review.


## Scrap upload implementation checkpoint

- Added `starter/andhra-cements-portal/src/ScrapSalesUpload.jsx` on the isolated rebuild branch.
- Wired it into the Scrap Reports → Uploads workspace as an administrator-only upload.
- Parser locates the header row in workbook sheets, supports the supplied field list (including the source spelling `Warehosue`), parses Excel serial and text dates, retains decimal quantities, and validates invoice/date/item/quantity.
- Logical import key is `Invoice No + Item Code`; repeated keys within one workbook are skipped and re-uploaded keys update through the existing `save_scrap_sales` RPC.
- The existing invoice-wise Scrap report uses a per-invoice maximum for Total Value, avoiding multiplication of the invoice total across multi-item rows.
- No UOM conversion or material UOM inference is performed.
- A separate Scrap cancellation table/RPC was not found in the database inventory. Therefore Scrap cancellation import/register and exclusion from Scrap reports remain blocked pending a versioned additive backend contract; no existing cancellation data was altered.
- Added `.github/workflows/feature-branch-build.yml`, which runs install/build checks only for this feature branch. It has no deploy job and cannot publish the old or new portal.


## Dispatch cancellation uploader checkpoint and Clinker report source finding

- Added `starter/andhra-cements-portal/src/CancelledInvoicesUpload.jsx` and wired it into Dispatch Reports → Uploads as an admin-only upload.
- It parses `InvoiceType, Invoicedate, Invoiceno`, skips duplicate invoice numbers within the workbook, previews validation, and calls the existing admin-only `save_cancelled_dispatch_invoices(p_rows)` RPC.
- The current cancellation save function's matched/unmatched summary checks `private.report_saved_lines`; it does not include the separate Clinker invoice table in that count. Cancellation rows are saved by invoice number and the existing Clinker customer report filters those numbers when reading combined saved lines.
- **Critical report-source gap:** `private.clinker_customer_report_data(p_date)`, called by `get_clinker_customer_report(p_date)`, builds its report from `private.report_saved_lines` where product code is CLN/CLINKER. It only joins the separate `clinker_dispatch_invoices` table to enrich customer names; it does not use separate Clinker invoice rows as the quantity/date source. Thus new uploads to the separate Clinker table are not automatically included in that customer report. Do not claim Clinker report parity until a versioned read-only report contract reconciles the combined historical source and separate current table without double counting.
- The feature-branch build workflow passed after both upload components were added. Latest verified build run: [GitHub Actions run 48555249897](https://github.com/gmrgstsolutions-netizen/Commercial-reports-portal/actions/runs/48555249897), commit `44d453be9c30a9b709403110326305df84bddb5b`. This is a build-only check; it does not deploy or write production data.


## Weighbridge snapshot upload implementation checkpoint

- Added `starter/andhra-cements-portal/src/WeighbridgeUpload.jsx` and connected it to the Weighbridge Reports → Uploads workspace.
- Pending Report import maps the approved Pending workbook fields to the existing `replace_weighbridge_snapshot('under_loading', ...)` contract. It validates Pass No, Vehicle No, First Weighment Date, DC Date, First Weight and DC Qty; duplicate Pass Nos within the selected workbook are skipped. Snapshot replacement is clearly confirmed before submit.
- Card Issue import maps RF CODE, Vehicle No, Date, Material, locations, transporter, supplier and invoice weight to `replace_weighbridge_snapshot('outside_gate', ...)`. It validates required keys and skips duplicate RF CODE values within the workbook. The existing RPC excludes vehicles already in Pending.
- Existing current snapshots were read-only checked before implementation: 27 Pending rows with 27 distinct Pass Nos; 12 Card Issue rows with 12 distinct RF CODE values.
- The existing RPC deletes/replaces the relevant snapshot, so the UI explicitly warns that the workbook must contain the complete current snapshot. No test upload was submitted and no production rows were changed.
- Completed Review Report upload is intentionally not enabled yet. Historical `weighbridge_completed` has 84,419 line keys but only 48,803 distinct Pass Nos. A Pass-No-only key would overwrite legitimate historical rows; a new completed-upload key strategy needs reconciliation before enabling that workflow.
- The component uses the already verified RPC and does not add or alter database objects.


## Cement + Trade/Non-Trade reconciliation preflight

- Added `starter/andhra-cements-portal/src/CementTradeReconciliation.jsx` and a separate selection in Dispatch Uploads.
- The preflight reads both workbooks, locates the header row, validates duplicate invoice keys in each source, and matches by normalized invoice number only (trimmed, case-insensitive, whitespace-free).
- Cement remains the primary row. A Trade/Non-Trade value is copied only where the corresponding Cement field is blank. Existing Cement values are not overwritten.
- All extra Trade/Non-Trade columns not already represented in Cement are appended to the consolidated output. No quantities are added; Cement Qty remains authoritative.
- The preflight requires one-to-one matching of all rows as requested. Missing matches, duplicate invoice keys or duplicate source headings prevent export and are shown as reconciliation errors.
- A downloadable workbook includes the enriched invoice data and a row-level reconciliation audit.
- The preflight intentionally does **not** call `save_cement_dispatch_details`: that RPC accepts only a limited set of fields and the current destination table cannot persist the full Cement/Trade source columns. Upload remains blocked here to avoid data loss. A separate additive storage/RPC contract is required before portal persistence.
- Feature branch build passed after the new component was wired into the Dispatch Uploads selector:
  - Reconciliation component build: [run 48556605937](https://github.com/gmrgstsolutions-netizen/Commercial-reports-portal/actions/runs/48556605937)
  - Latest branch integration build: [run 48556640103](https://github.com/gmrgstsolutions-netizen/Commercial-reports-portal/actions/runs/48556640103)
- No Supabase schema, production rows, or deployments were changed.


## Additive Cement reconciliation storage contract draft

- Added `docs/CEMENT_TRADE_STORAGE_CONTRACT_DRAFT.sql` as a **draft only**. It has not been run against Supabase.
- Proposed storage is a new private table `private.cement_dispatch_reconciliation_v1`, separate from the existing Cement table. It retains the raw Cement object, raw Trade/Non-Trade object and complete consolidated object as JSONB, along with invoice number, authoritative Cement dispatch date/MT quantity, source filenames and audit metadata.
- Proposed save RPC is versioned `public.save_cement_dispatch_reconciliation_v1(jsonb)`; role checks are limited to active admin/dispatch uploader/uploader profiles. It rejects duplicate invoice keys in a batch and upserts corrected invoices by invoice number.
- The draft enables RLS on the private table, revokes direct table access, and limits RPC execution to authenticated users. It still requires a formal migration workflow, security review, and validation against actual workbook payloads before use.
- A separate read/report RPC is explicitly required before reports can consume this table; it must exclude invoice numbers in the existing cancellation register and count Cement MT once per invoice. Existing reports and legacy RPCs are not changed by the draft.
- No Supabase migration was applied; no production rows, schema, permissions, or old portal behavior changed.
