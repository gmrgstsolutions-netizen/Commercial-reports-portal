# V1 Portal Source-Code Gap Audit

**Reviewed:** 10 December 2026  
**Branch:** `feature/legacy-dispatch-weighbridge-rebuild`  
**Status:** Code audit plus follow-up UI safety patch. No database or legacy backend was changed.

## 1. Scope inspected

Inspected the feature-branch versions of:
- `src/CementDispatchUpload.jsx`
- `src/CementTradeReconciliation.jsx`
- `src/ClinkerDispatchUpload.jsx`
- `src/ScrapSalesUpload.jsx`
- `src/CancelledInvoicesUpload.jsx`
- `src/main.jsx`
- `package.json`

The portal build workflow for the source-mapping commit completed successfully (Build #44). That validates compilation only; it does not validate source workbook correctness or backend data safety.

## 2. Critical safety finding — current legacy writes

The new portal branch still contains upload components that call existing production RPCs:

| Component | Current write path | Consequence |
|---|---|---|
| CementDispatchUpload | `save_cement_dispatch_details` | Writes to the legacy narrow Cement table; does not preserve the agreed full source row |
| ScrapSalesUpload | `save_scrap_sales` | Writes to the legacy Scrap table using candidate invoice+item key and mapped fields |
| CancelledInvoicesUpload | `save_cancelled_dispatch_invoices` | Writes to the legacy current-state cancellation register, not append-only V1 history |
| ClinkerDispatchUpload | No database write | Correctly preview/export only pending V1 storage and reporting |

These were existing component behaviors discovered during the audit. A follow-up feature-branch patch has now replaced the three legacy submit buttons with explicit V1-disabled notices. The underlying legacy RPC functions remain in source as unused handlers but are no longer reachable through those upload screens. No upload was submitted and no database change was made.

**Safety patch applied:** The visible submit controls for Cement, Scrap and dispatch-cancellation uploads are now replaced with warning notices on the feature branch. This prevents normal UI submission to the legacy RPCs. The legacy handler functions remain dead code and should be removed in a later cleanup after review. Do not alter the legacy RPCs or old portal.

## 3. Component-specific gaps

### 3.1 CementDispatchUpload.jsx — high priority

Observed behavior:
- Reads only the first worksheet.
- Detects a header row by InvNo, Dispatchdate and ItemCode.
- Maps a restricted subset into a legacy RPC payload.
- Sets OA number, Packslip number and district to empty strings.
- Does not retain the full 34 agreed Cement source columns in its submitted payload.
- Uses a batch loop that writes each 500-row chunk separately; a later chunk failure can leave earlier chunks saved.
- Its local header normalizer removes punctuation, which is acceptable for matching header labels but must not be reused for invoice identity.
- Current duplicate check is within the workbook only; it cannot validate committed V1 state.

Required V1 behavior:
- Retain every original source field and original row payload.
- Profile all worksheets or explicitly select the correct source sheet; report which sheet is used.
- Keep source precision and report date as Dispatchdate.
- Use trim + uppercase only for invoice identity, preserving punctuation/internal characters.
- Stage, validate and publish through the V1 batch contract, with all chunks treated as one publication unit.
- Never silently substitute missing OA/Packslip/District fields with invented values.

### 3.2 CementTradeReconciliation.jsx — high priority

Observed behavior:
- Reads the first worksheet in each workbook that contains required headers.
- It correctly retains Cement nonblank values, fills blank shared columns and retains Trade-only columns in the export.
- It checks duplicate and unmatched invoice numbers and keeps Cement Qty authoritative.
- It is preview/export-only; no DB save is attempted.
- The inspected `invoiceKey()` function uses `clean(v).toUpperCase()`, which correctly trims outer whitespace and uppercases while preserving punctuation and internal characters. Header matching separately uses punctuation-insensitive `norm()`. This distinction is correct and should be preserved; do not replace invoiceKey with norm().
- It validates Qty as numeric but does not verify exact source decimal precision or numeric-cell semantics for every field.
- The exported workbook does not include a complete row-level source payload/checksum provenance for every original column and source sheet metadata.

Required V1 behavior:
- Preserve the existing dedicated invoice-key normalizer: trim outer whitespace + uppercase only.
- Keep punctuation-insensitive header-name normalization separate from invoice-key normalization; add regression tests for punctuation-bearing invoice numbers.
- Retain raw source rows, exact source headings, worksheet names, row numbers and source file metadata.
- Keep the current strict one-to-one match gate and Cement-authoritative Qty rule.
- Include row-level differences and unmatched/duplicate diagnostics in reconciliation output.

### 3.3 ClinkerDispatchUpload.jsx — medium priority

Observed behavior:
- Requires all 22 agreed source headers.
- Preserves all source columns in an export sheet.
- Correctly treats InvoiceDate as report date and Shippeddate as separate.
- Blocks duplicate invoice numbers in the workbook.
- Does not submit to Supabase, which is appropriate until V1 storage/RPCs are approved.
- Uses invoice number trim + uppercase; this matches the currently agreed normalization rule.
- Does not calculate a file checksum or validate invoice uniqueness against historical committed V1 rows.

Required V1 behavior:
- Retain preview-only until approved V1 import API is available.
- Add source file/sheet provenance and checksum.
- Distinguish duplicate source rows from corrected re-uploads only after the server checks committed history.
- Validate the source invoice grain across all historical workbooks before a unique constraint is chosen.

### 3.4 ScrapSalesUpload.jsx — critical identity and financial gaps

Observed behavior:
- Reads a worksheet with the minimum four required headers and maps a subset of 19 source fields.
- Converts quantity and financial values to JavaScript Number.
- Creates candidate line key from normalized invoice + item code and marks later occurrences as duplicates.
- Writes through legacy `save_scrap_sales`.
- Sends Totalvalue on each item row.
- Does not compare repeated Totalvalue values across invoice lines before save.
- Does not retain complete original source row/header payload in the legacy RPC submission.
- Current duplicate logic will collapse a legitimate repeated InvoiceNo + ItemCode source line if it occurs within the workbook.

Required V1 behavior:
- Disable legacy submit for the new V1 source contract.
- Preserve the complete raw source row and original `Warehosue` header spelling.
- Do not enforce invoice+item uniqueness until all eight previously observed repeated pairs are classified against source workbooks.
- Validate invoice-level Totalvalue consistency; count it once per invoice in invoice-level summaries.
- Preserve quantity precision and leave UOM unmapped; never aggregate unlike materials.
- Use server-side staging and validation before any publication.

### 3.5 CancelledInvoicesUpload.jsx — high priority

Observed behavior:
- Reads InvoiceType, Invoicedate and Invoiceno.
- Deduplicates by invoice number within the workbook.
- Writes to legacy `save_cancelled_dispatch_invoices`.
- Legacy storage is current-state keyed by invoice number; it does not implement the V1 append-only correction/revoke/reinstate event history.
- Client message reports matched/unmatched counts returned by the legacy function, but this does not prove independent Cement and Clinker match coverage.

Required V1 behavior:
- Disable legacy submit for the new V1 cancellation contract.
- Stage source events and retain unmatched events.
- Match by normalized invoice number alone against Cement and Clinker independently, regardless of InvoiceType.
- Keep original source dispatch rows; apply cancellation as a report filter.
- Implement append-only admin correction actions in the approved V1 API.

## 4. Report path observations

`main.jsx` still defines legacy dispatch and Scrap report RPC names, including `get_state_district_report`, `get_clinker_customer_report`, `get_transporter_dispatch_report`, `get_under_loading_report`, `get_trade_non_dispatches`, `get_invoice_wise_report_v2`, `get_scrap_sales_report` and `get_scrap_invoice_wise_report_v2`.

These are legacy report paths and are not the proposed V1 report endpoints. The new V1 Clinker data cannot be represented as report-ready merely because the Clinker preview/export exists. Before switching the new portal's report views, implement and test independent V1 report RPCs using the agreed canonical dates, cancellation filters and aggregation grains.

The existing UI may continue to show current legacy reports while the V1 reports are built in parallel, but labels and data sources must make the distinction clear. Do not silently mix V1 and legacy datasets.

## 5. Recommended isolated implementation sequence

1. Add a V1-only feature flag/data-source boundary in the new portal; do not modify old portal or existing production report functions.
2. Make new-contract Cement, Scrap and dispatch-cancellation upload components validation/export-only until V1 RPCs exist; ensure no click path invokes the legacy save RPCs for those workflows.
3. Correct the dedicated invoice-key normalization in Cement/Trade reconciliation without changing header normalization.
4. Add shared source-file provenance, raw-row retention and structured validation diagnostics to all V1 import previews.
5. Implement V1 server-side batch staging/validation/atomic publication only after the storage and security design is explicitly approved.
6. Implement read-only V1 report RPCs and reconcile them against historical source files before exposing V1 report tabs.
7. Keep the existing legacy reports available separately until the V1 comparison and cutover are approved.

## 6. Release blockers

- Original 2023+ Cement, Trade/Non-Trade, Clinker, Scrap and ReversedInvoice workbooks are not currently available in the Library search results.
- The eight repeated Scrap invoice/item candidate pairs are not classified.
- No V1 schema or RPCs have been created.
- The Packer Cleaning security/dependency finding from the prior audit remains separate and unresolved; do not modify its tables, triggers or privileges as part of dispatch V1.
- Build success is not a data validation or production readiness sign-off.

## 7. Explicit non-actions

This audit did not:
- call any upload RPC;
- change Supabase schema, grants, RLS, data or functions;
- change old portal code or production deployment;
- change APK code;
- import historical workbooks;
- create an executable migration.

**Conclusion:** The new portal has useful preview foundations, but the Cement, Scrap and cancellation submit buttons still target legacy production RPCs. The next safe code change should remove that legacy write path from the new V1 workflow before adding any V1 persistence.


## 8. Follow-up safety patch

After this audit, the following feature-branch UI controls were changed:
- `CementDispatchUpload.jsx`: legacy Cement submit button replaced by a V1-disabled notice.
- `ScrapSalesUpload.jsx`: legacy Scrap submit button replaced by a V1-disabled notice.
- `CancelledInvoicesUpload.jsx`: legacy cancellation submit button replaced by a V1-disabled notice.

The Clinker screen was already preview/export-only. This patch is a UI safety boundary, not a security boundary: it does not remove or revoke legacy RPC permissions and does not change backend functions. Future V1 upload functionality must use separately approved server-side RPCs and authorization checks.


## 9. Audit correction after direct source reinspection

A prior audit bullet incorrectly stated that Cement/Trade invoice identity removed punctuation. Direct inspection of the current feature-branch `CementTradeReconciliation.jsx` confirms `invoiceKey(v)` is `clean(v).toUpperCase()`, so punctuation is preserved and only outer whitespace is trimmed. Header matching uses a separate punctuation-insensitive normalizer. No code change was needed for this rule. The audit's implementation action is corrected accordingly; a regression test should lock this behavior in.


## 10. Scrap V1 preview provenance and source-row retention

The Scrap preview now exports the original source fields alongside normalized report fields, source worksheet/name, header list, row numbers, SHA-256 checksum when browser crypto is available, and a source provenance worksheet. It validates date values by calendar round-trip and flags nonnumeric nonblank financial source values rather than silently accepting them.

Repeated Invoice No + Item Code keys are flagged with the first source row number, but all source rows remain in the preview export. This is intentionally conservative: the feature branch does not yet discard same-key rows or assume a unique source-line identity without validating the original historical workbooks. No UOM conversion, quantity aggregation, database save, or legacy RPC call is performed by this screen.

## 11. Cement + Trade/Non-Trade source preservation and invoice-key regression coverage

The feature branch now extracts invoice identity into the shared `src/dispatch/invoiceKey.js` helper. The normalization is deliberately limited to trimming outer whitespace (including non-breaking spaces) and uppercasing. It preserves punctuation and internal spaces; header-name normalization remains separate and punctuation-insensitive.

Automated Node tests now cover case/outer-whitespace normalization, punctuation distinctions, internal spaces, non-breaking spaces, and nullish values. The feature-branch build workflow runs these tests with the diagnostics response-contract tests.

The reconciliation export now includes separate `Cement Raw Source` and `Trade Non-Trade Raw` worksheets. Each retains the original source headings, source values and Excel row number, in addition to the consolidated invoice-wise sheet, reconciliation audit and source provenance sheet. This preserves supplementary values that are not selected into the consolidated row because a populated Cement field remains authoritative.

The workflow remains preview/export-only. No V1 save RPC exists or is invoked, and no Supabase data is written. The latest code change is awaiting its feature-branch build result; this section records implemented source behavior, not production readiness.


## 12. Scrap cancellation source availability boundary

The historical diagnostics contract now reports `scrap_cancellation_match` with status `unavailable`, a null count, and reason code `SCRAP_CANCELLATION_SOURCE_NOT_PRESENT`. It must not be represented as a completed check with count zero. The read-only source registry also identifies the missing source explicitly, and the M7 check is labelled unavailable.

The audited schema did not identify a dedicated Scrap cancellation source. The existing `private.cancelled_dispatch_invoices` source is documented for Cement and Clinker cancellation matching only; it must not be assumed to contain Scrap cancellation events. Therefore Scrap cancellation exclusion and a separate Cancelled Scrap Register remain blocked until an authoritative Scrap reversal/cancellation source is identified and its columns and matching rules are confirmed.

This is a reporting-contract and documentation change only. No source table, schema, RPC, grant, RLS policy, production record, old portal or APK was changed. A regression test verifies the unavailable/null-count contract.

## 13. Packing Plant stoppage / automatic-cleaning root-cause audit (11-Dec-2026)

**Scope:** Read-only inspection of the live Supabase function/rows and feature-branch source. No production rows, functions, triggers, schema, grants, portal deployment or APK were changed.

### Confirmed source interaction

- `starter/andhra-cements-portal/src/PackingPlantConnected.jsx` saves a shift by deleting every `pp_stoppages` row for the selected `shift_id`, then inserting the newly calculated No-trucks intervals.
- The live database has an `AFTER INSERT OR UPDATE OR DELETE` trigger on `pp_stoppages` that calls `private.sync_auto_packer_cleaning_from_stoppage()`.
- The trigger calls the automatic-cleaning recomputation. That recomputation deletes generated residuals and restores archived original No-trucks rows from `pp_auto_packer_cleaning_adjustments` before rebuilding cleaning.
- Therefore, the UI's delete-and-reinsert replacement can interleave with trigger-driven restoration. On repeated saves this is a credible, code-supported path to duplicate No-trucks rows. The 10-Dec live data showed identical interval groups repeated in 2–4 separate insert batches, with matching created-at batches. This is not merely a duplicate display issue.
- The cleaning generator's residual selection chooses one matching No-trucks row, while its later overlap check sees other duplicate rows as conflicting stoppages. That can suppress the automatic cleaning row even when the interval is otherwise eligible.

### Live function versus checked-in migration drift

The live `public.get_packing_plant_stoppage_report(date,date)` currently joins automatic cleaning by `auto_shift_date`, but includes Shift C only when its saved times are exactly 05:30–06:00. This hard-coded clock condition is inconsistent with the agreed rule: any eligible 30-minute cleaning interval in Shift C must be included, including intervals crossing midnight.

The checked-in migrations `20261207153000_include_packer_cleaning_in_adjusted_stoppage_timeline.sql` and `20261207154500_correct_overnight_packer_cleaning_end_minute.sql` are not an exact source copy of the live function: they join by `business_date` and do not carry the live `auto_shift_date` / `auto_shift_code` logic. The source migration history therefore cannot safely be treated as a reproducible representation of the current live function.

### Required safe correction (not yet implemented)

1. Replace the UI's multi-statement delete/insert workflow with one transaction-backed, idempotent server operation. It must set the internal cleaning guard while replacing the shift's running/stoppage rows, then invoke cleaning recomputation once after the complete replacement is committed within the same transaction.
2. Do not "fix" duplicate history by deleting live rows in bulk. First preserve the original rows and produce an admin-reviewed duplicate inventory; any historical cleanup needs explicit approval and an audit trail.
3. Keep automatic cleaning keyed by the originating shift date/code, while displaying its actual calendar date/time. Remove the fixed 05:30–06:00 Shift C filter; calculate overnight intervals from the stored start/end times and exact 30-minute duration.
4. Keep cleaning excluded for Bulk Loading, skip shifts without a qualifying run, and prevent overlap with actual running/manual stoppages. Preserve the residual No-trucks balance without double counting the cleaning duration.
5. Reconcile adjusted Bulk running/stoppage minutes from one shared minute-level calculation so Performance and Daily Stoppage reports cannot differ by two minutes.

### Required regression coverage before enabling the corrected save path

- Save an unchanged shift repeatedly: one logical set of stoppage intervals remains; no duplicate rows are created.
- Change running intervals and save again: old residuals are restored/replaced exactly once and cleaning is recalculated once.
- Delete a running interval and save: no stale cleaning or stale residual interval remains.
- Generate A, B and C cleaning independently; test Shift C at different valid times, including a cross-midnight interval.
- No cleaning when the shift has no run; no cleaning for Bulk; no overlap with run/manual stoppage; no 30-minute double deduction.
- Sum of running + stoppage minutes remains exactly 1,440 for a complete day; Bulk minutes agree between Performance and Daily Stoppage reports.

**Implementation status:** Findings and acceptance tests documented only. Supabase CLI is not available in this execution environment, so no new migration was generated. No production database change is authorized or performed. The current UI replacement path remains a release blocker until the transaction-backed save operation and tests are implemented.


## 14. Dispatch-weighted TPH adjustment correction (11-Dec-2026)

**Rule clarification:** For fresh daily records from 04-Dec-2026, dispatch quantity is authoritative. The original running-minute totals are allocation weights only; they must not be converted into a hard production-capacity ceiling. After grade allocation, calculate each unit's adjusted running minutes from its allocated production and its permitted TPH band. Preserve the raw intervals and original source values for audit.

### Required calculation

1. Exclude cancelled invoices and total OPC53H bagged, PPC bagged (PPCH/PPCL/PPCSUPERL), and bulk dispatch (OPC53B/PPCB) separately.
2. For Packer 1/2/3, derive each unit's share of the day's bagged dispatch from its raw running minutes divided by the combined raw running minutes of the three packers. These are allocation weights, not production limits.
3. Allocate those unit totals by the latest grade priority: P1 gets OPC first; P3 gets PPC first and then any remaining OPC; P2 gets remaining OPC first and then remaining PPC. Bulk receives its own OPC/PPC bulk dispatch total.
4. Calculate adjusted running time from allocated quantity and the selected TPH. Keep P1/P2 within 95–102 TPH, P3 within 130–140 TPH, and Bulk within 115–120 TPH. If the raw implied TPH is above the maximum, extend runtime to the maximum TPH; if below the minimum, reduce runtime to the minimum TPH; if already within range, retain the raw runtime.
5. Recalculate stoppage as the remaining day minutes, preserving fixed 30-minute cleaning intervals and proportionally reconciling the remaining stoppage intervals. If required running minutes exceed the available 1,440 minutes, flag the day as infeasible rather than silently clipping production or reporting an out-of-range TPH.
6. Performance, Daily Running Hours, Daily Stoppage and Daily Packing Summary must consume the same minute-level adjusted result. Historical grade-wise uploads through 03-Dec-2026 remain unchanged.

### 10-Dec-2026 read-only calculation check

Verified from source dispatch rows (after cancellation exclusion) and stored raw running intervals:

- OPC bagged 1,540.50 MT; PPC bagged 1,489.50 MT; total bagged 3,030.00 MT.
- Bulk dispatch 1,875.18 MT. Its recorded 15:40 running time implies 119.69 TPH, already within the 115–120 TPH band, so it remains 15:40 rather than being forced to 120 TPH.
- Raw packer running weights: P1 275 min, P2 805 min, P3 310 min (total 1,390 min).

Applying the allocation-weight formula gives:

| Unit | Allocated quantity (MT) | Adjusted running time | TPH |
|---|---:|---:|---:|
| Packer 1 | 599.46 | 05:52:37 | 102.00 |
| Packer 2 | 1,754.78 | 17:12:14 | 102.00 |
| Packer 3 | 675.76 | 05:10:00 | 130.79 |
| Bulk Loading | 1,875.18 | 15:40:00 | 119.69 |
| **Total** | **4,905.18** | — | — |

Grade allocation under the agreed priority: P1 OPC 599.46 MT; P3 PPC 675.76 MT; P2 remaining OPC 941.04 MT and remaining PPC 813.74 MT. The packer and bulk totals reconcile to dispatch to 0.01 MT. Daily stoppage balances are respectively P1 18:07:23, P2 06:47:46, P3 18:50:00 and Bulk 08:20:00 (minute rounding may create a one-second display difference).

**Important status:** This is a read-only calculation validation, not a regenerated official report. The live report RPC still uses the old capacity-ceiling allocation. The corrective migration is now prepared on the isolated feature branch, including dispatch-weighted allocation, TPH feasibility status, duplicate-safe A/B/C cleaning, and overnight calendar-date display; it has not been applied. No production database, source function, stoppage row, old portal or APK was changed. Do not send the current live Daily Stoppage report as corrected until the migration is reviewed, applied with approval, and the report RPCs are re-run and checked.


### 10-Dec cleaning diagnosis and planned correction

Read-only inspection confirms that identical Planned / No trucks intervals are repeated in `pp_stoppages` (P1 intervals repeated four times, P2 three times, P3 twice). The cleaning generator selected one residual row, but its overlap guard treated the other identical copies as independent stoppages, so valid A/B cleaning windows were rejected. The new migration archives every identical residual row for the candidate window, deletes those copies together, and inserts one residual tail; the archived source rows are restored on the next recomputation. The report query also collapses identical source intervals for display without deleting stored history.

For 10-Dec, the stored run intervals qualify for A/B cleaning at P1 10:50, P2 11:20 and P2 19:05, P3 19:30. Existing C cleaning for P2/P3 occurs 11-Dec 05:30–06:00 and remains associated with originating date 10-Dec. The migration exposes a separate `calendar_date` so the visible report date is 11-Dec for those C-cleaning rows. Applying the migration will regenerate the 10-Dec cleaning schedule once; this has not been applied to production.


### 11-Dec feature-branch implementation status

The isolated migration now also:
- Replaces the row-level stoppage trigger with separate statement-level INSERT / UPDATE / DELETE triggers using transition tables, so bulk saves cause one cleaning recomputation per SQL statement.
- Adds `public.replace_packing_plant_shift_stoppages(p_shift_id,p_stoppages)`, restricted to active admin/uploader profiles. It replaces a shift's stoppages in one transaction, suppresses intermediate trigger runs, and recalculates cleaning once after the replacement.
- Archives all identical No-trucks residual rows that cover a cleaning window, deletes the duplicates together while cleaning is active, and inserts only one adjusted residual tail. Original rows remain archived for restoration.
- Preserves adjusted minute-level running/stoppage totals in the Daily Stoppage UI and Excel export; it no longer rounds adjusted daily totals to five-minute blocks. Clock display uses minute precision so displayed Stop/Start/Duration values remain consistent.

The UI now calls the atomic stoppage replacement RPC instead of separate client-side DELETE and INSERT requests. Regression tests cover the 10-Dec allocation, permitted TPH bands, overnight cleaning calendar date, duplicate-safe cleaning, atomic save wiring, and minute-level report display.

Feature-branch build and regression workflow passed: [Build run 48714442453](https://github.com/gmrgstsolutions-netizen/Commercial-reports-portal/actions/runs/48714442453). This verifies the source build and static/regression tests; it does not apply the Supabase migration or regenerate the live report.


Additional feasibility safeguard (11-Dec): when the calculated running time exceeds the available 24-hour day, the report retains the full dispatch-derived production quantity, marks the day `INFEASIBLE - REQUIRED RUNNING TIME EXCEEDS 24-HOUR DAY`, and returns a blank TPH rather than displaying a false out-of-range rate. The same TPH suppression is applied to the running-interval report rows. The feature-branch build for this correction passed (60 tests, zero failures): [run 48715034187](https://github.com/gmrgstsolutions-netizen/Commercial-reports-portal/actions/runs/48715034187).


## 11-Dec production application and 10-Dec report verification (supersedes earlier pending-status notes)

The approved production migrations were applied successfully to the live Supabase project. The repository migration filenames are aligned to the versions recorded by Supabase:

- `20261211045444_dispatch_weighted_tph_and_dynamic_cleaning.sql`
- `20261211045541_fix_stoppage_report_calendar_date_replacement.sql`
- `20261211045858_ignore_stale_whole_day_stoppages_for_cleaning.sql`

The second migration repairs the historical-summary JSON projection so `calendar_date` is added only to stoppage rows. The third migration prevents stale full-day No-trucks placeholders from blocking valid cleaning windows or being double-counted when detailed intervals exist. Original source stoppage rows remain retained for audit; raw dispatch and running-interval source rows were not modified.

Security verification after application:
- `public.pp_auto_packer_cleaning_adjustments` has RLS enabled; direct `anon` and `authenticated` table privileges are revoked.
- `public.replace_packing_plant_shift_stoppages(uuid,jsonb)` is executable by `authenticated`, not by `anon`.
- The Supabase issue scan no longer reports RLS disabled for the cleaning archive or anonymous execution for the shift-replacement RPC.

### Regenerated 10-Dec-2026 report

The live RPCs were re-run and cross-checked:
- `get_packing_plant_stoppage_report`
- `get_packing_plant_performance_report`
- `get_packing_plant_integrated_report('shift_production')`
- `get_packing_plant_integrated_report('daily_summary')`

Dispatch reconciliation is exact: bagged dispatch 3,030.00 MT + bulk dispatch 1,875.18 MT = **4,905.18 MT**.

| Unit | Production (MT) | Adjusted running minutes | Display running time | TPH |
|---|---:|---:|---:|---:|
| Packer 1 | 599.46 | 352.62 | 05:53 | 102.00 |
| Packer 2 | 1,754.78 | 1,032.23 | 17:12 | 102.00 |
| Packer 3 | 675.76 | 310.00 | 05:10 | 130.79 |
| Bulk Loading | 1,875.18 | 937.59 | 15:38 | 120.00 |
| **Total** | **4,905.18** | **2,632.44** | **43:53** | — |

The live Daily Summary reports 43.88 running hours and 52.12 stoppage hours across the four sections. TPH values remain within each asset's agreed range. The earlier read-only estimate that retained Bulk at 15:40 / 119.69 TPH is superseded by the regenerated live result, which correctly adjusts Bulk to the 120.00 TPH upper bound.

Automatic cleaning now appears after the last qualifying run interval:
- Packer 1 — A: 10:50–11:20.
- Packer 2 — A: 13:30–14:00; B: 19:05–19:35; C: 11-Dec 00:00–00:30.
- Packer 3 — B: 19:30–20:00; C: 11-Dec 00:00–00:30.
- Bulk Loading — no automatic cleaning.

The C-shift cleaning rows retain originating shift date 10-Dec and display their actual calendar date, 11-Dec. No cleaning is fabricated for a shift without a qualifying run. The report UI maps `calendar_date` into the Date column.

The feature-branch source build and regression checks passed after the migration files and tests were synchronized: [workflow run 48717489991](https://github.com/gmrgstsolutions-netizen/Commercial-reports-portal/actions/runs/48717489991) — 65 tests passed, zero failed. This is a source build check, not a portal deployment.

The old portal and APK were not changed or deployed as part of this work.
