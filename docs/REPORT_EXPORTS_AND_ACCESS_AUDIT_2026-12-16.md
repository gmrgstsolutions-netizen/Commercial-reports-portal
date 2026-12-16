# Report Exports and Read-Access Audit — 16 December 2026

## Scope

Reviewed the feature branch `feature/legacy-dispatch-weighbridge-rebuild` and staging Supabase project only. No production database, existing portal, scheduled uploads, or APK was changed.

## Excel exports present in the feature branch

- **Dispatch:** `downloadDispatchExcel` creates an XLSX workbook for the selected dispatch report view.
- **Weighbridge:** `downloadWeighbridgeExcel` creates an XLSX workbook for the selected weighbridge report view. Transaction invoice arrays are flattened into invoice-detail columns.
- **Scrap:** `downloadScrapExcel` creates an XLSX workbook for the selected Scrap report view.
- **Packing Bags Daily Stock Ledger:** `downloadPackingBagLedgerExcel` exports the filtered date range and optional bag type. It includes opening balance, receipts, consumption, damages, closing balance, and consumption source; quantities retain decimal precision.

These are source-code checks, not workbook acceptance tests against user-provided operational workbooks. Final Excel layout/values still require internal runtime verification after a current staging deployment is available.

## Scrap invoice-wise read permission correction

The portal exposes Scrap invoice-wise reporting to active report users, but the staging RPC `public.get_scrap_invoice_wise_report_v2` originally permitted only `viewer` and `admin` roles. This conflicted with the active uploader roles used elsewhere in the portal.

Migration `20261216223000_allow_active_uploaders_to_read_scrap_invoice_reports.sql` was applied to staging and committed to the feature branch.

Verified after migration:
- `viewer`, `admin`, `uploader`, `dispatch_uploader`, and `weighbridge_uploader` are included in the function's active-role check.
- The viewer date-range helper remains in place.
- The function remains SECURITY DEFINER.
- No write privileges or direct table DML grants were added by this migration.

## Build verification

- GitHub Actions feature-branch build run #615 completed successfully.
- Diagnostics Edge Function type-check passed.
- Read-only inventory mapper tests passed.
- Diagnostics response contract validation passed.
- Vite portal build passed.

## Release blocker

The latest READY Vercel preview still points to commit `0c52ed8b11640af012dfda742750ea4ee67b02c2`, while the feature branch is at `cd620a297a54b1643207126a84a0c4f86be808c7`. The Vercel API refused a new preview deployment with `402 payment_required` and `api-deployments-free-per-day` (more than 100 deployments in the daily window; retry-after 24 hours). No billing or plan settings were changed.

The older READY preview must not be treated as containing the latest report export, shared date parser, payroll display, or Scrap invoice permission changes.

## Remaining acceptance items

1. Deploy the current feature-branch commit to the staging Vercel project once the deployment quota permits.
2. Verify sign-in, PIN enrollment/session continuity, uploader and viewer permissions in the browser.
3. Load representative dispatch, weighbridge, Scrap, Packing Plant, and bag-ledger reports and inspect each generated workbook's sheet names, row counts, totals, dates, and numeric precision.
4. Keep attendance/payroll acceptance blocked until authorized staging employee master data and a representative attendance workbook are supplied.
5. Keep three bag-type historical usage gaps blocked until the authoritative `PP Bags.xlsx` is available.
6. Keep Scrap Sales cloud save disabled until stable source-line identity is confirmed.
7. Complete outstanding Weighbridge unmatched-record reconciliation without forcing a match.

## Data protection

No production writes, employee/attendance PII copies, historical report rewrites, or old-portal changes were performed as part of this audit.


## Active uploader report-RPC smoke test — 16-Dec-2026

Using the active staging uploader identity `commercial@andhracements.in`, read-only report calls were executed inside a transaction and rolled back. No data was changed.

- Dispatch invoice-wise report returned successfully for 12-Dec-2026: 26 matching rows in the report count, 10 returned under the explicit test limit.
- Scrap invoice-wise report returned successfully for 1-Dec through 16-Dec-2026: 0 matching rows in that date range (no authorization or function error).
- Scrap summary returned the expected `rows`, `fy_start`, and `report_date` structure.
- Weighbridge date report, product summary, transaction report, raw-material report, pending report, and outside-gate report all returned successfully for 12-Dec-2026. The JSON report functions returned their expected top-level data keys; pending/outside reports returned grouped result rows.
- Under Loading, Clinker Customer, and Packing Plant Day Dispatches report calls also returned successfully; Packing Plant Day Dispatches returned 26 rows.
- This verifies staging database RPC execution and response shapes for the active uploader identity. It is not a substitute for browser UI testing or checking downloaded workbook formatting and totals.


## Packing Plant calculation and automatic-cleaning audit — 16-Dec-2026

Read-only source and staging checks were completed for the post-adjustment period 4–16 Dec 2026.

- The staging report function applies the new TPH adjustment from **4-Dec-2026**; dates before that retain recorded running minutes.
- Dispatch-driven allocation code follows the configured sequence: P1 receives OPC only; P2 receives residual OPC before its PPC allocation; P3 receives PPC capacity first and may take remaining OPC; Bulk uses bulk dispatch.
- Packer cleaning is generated by staging database synchronization functions, not by the React running-hours screen. Six related synchronization triggers are installed across shift, running-interval, stoppage and daily-reason records.
- The report returned **45 automatic Packer Cleaning rows** across the available 8 report dates in the requested period. All 45 are exactly 0.50 hours (30 minutes).
- The report returned **zero infeasible TPH-adjustment rows**. Four asset/date rows reported **NO RUNNING-HOUR BASIS - CANNOT ALLOCATE**; these must remain exceptions for operational review rather than receiving invented running hours.
- The report's cleaning rows are represented as Process / Planned / Packer Cleaning, and the C-shift cross-midnight rows carry the next calendar date while retaining the original business date.

This was a read-only authenticated staging RPC test inside a transaction that was rolled back. No production records, historical submissions, or staging business data were changed. The report function's calculation output is verified for the available staging sample; final workbook appearance and full business acceptance still require browser verification after a current deployment.

- A second calculation check used the report's unrounded `day_running_minutes` field (not the display-rounded hours): all **32 asset/day rows** with dispatch-derived production fell inside their configured TPH bands; minimum achieved rate was 95.000 TPH and maximum was 130.839 TPH. No row had positive production with zero running minutes. This avoids a false warning caused by recomputing TPH from the two-decimal display-hours field.
