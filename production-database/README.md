# Andhra Cements Production database corrections

**Production Supabase project:** `arimgpcocnbuumwfxkmp`  
**Applied:** 22-Dec-2026  
**Scope:** Function definitions and private helper functions only. No business rows, uploads, schema tables, APK, scheduler, portal deployment, or traffic routing were changed.

## Applied migrations

| Production migration version | Name | Source |
|---|---|---|
| `20261222043806` | `production_report_permissions_cancellation_and_weighbridge_20261222` | [SQL migration](migrations/20261222043806_production_report_permissions_cancellation_and_weighbridge.sql) |
| `20261222044001` | `cement_invoice_amount_precedence_20261222` | [SQL migration](migrations/20261222044001_cement_invoice_amount_precedence_20261222.sql) |
| `20261222044253` | `packing_bag_stock_no_negative_and_opc_grey_fallback_20261222` | Final function source snapshot below |
| `20261222044532` | `packing_bag_usage_indexed_cancellation_and_white_to_grey_allocation_20261222` | Final function source snapshot below |
| `20261222045034` | `packing_bag_usage_indexed_source_joins_20261222` | Final function source snapshot below |

Final Packing Bag function definitions are preserved in [the canonical SQL snapshot](snapshots/20261222_packing_bag_final_functions.sql). It contains the current definitions of `private.packing_bag_usage_daily`, `public.get_packing_bag_ledger`, and `public.get_packing_bag_stock_statement`. Final private permission/cancellation helpers are preserved in [the helper snapshot](snapshots/20261222_private_report_helpers_final.sql).

## Implemented behavior

- Added a private viewer report-permission guard and indexed cancellation lookup helpers. Helper execution is revoked from `PUBLIC`, `anon`, and `authenticated`; public RPC ACLs were preserved.
- Enforced viewer permission keys for Invoice, State, Monthly/Yearly, Scrap, Scrap Invoice, Trade/Non-Trade, Under Loading, and the applicable Weighbridge report paths. Existing admin/uploader role gates and date guards remain in place.
- Excluded cancelled invoices from Invoice-wise, Monthly/Yearly, Trade/Non-Trade, transporter, and Packing Plant dispatch-match calculations. Trade/Non-Trade and saved-line summaries also check the Cement invoice linked by `line_key`.
- Excluded packslips already present in Cement Dispatch from the latest Under Loading allocation snapshot.
- Aligned pending Weighbridge Stone Chips and Chrome Sludge labels with completed-record normalization.
- Corrected future Cement imports to prefer the ERP `invoice_amount` field when populated; `total_value` remains mapped independently.
- Reallocated OPC White consumption beyond available White stock to OPC Grey, preserving total consumption and damages. The daily ledger now clamps closing stock at zero and records any remaining shortage in `consumption_source` / stock-shortfall totals rather than showing negative balances.

## Production verification performed

- Viewer permission helper: a viewer without Invoice permission was denied; a viewer with Invoice permission passed.
- Cancellation helper: a known cancelled invoice returned true; a known active invoice returned false.
- Under Loading latest snapshot: 17 allocation rows, 7 already invoiced packslips excluded, 10 pending rows totaling 333 MT.
- Packing Bag FY opening balances on 01-Apr reconcile to 33,029 NOS.
- Packing Bag ledger from 01-Apr through 22-Dec: all 8 active bag types had zero negative closing-balance days.
- OPC White was exhausted on 12-Dec; OPC Grey consumption began on 13-Dec. 63,601 NOS consumption and 25 NOS damages were transferred to Grey; combined White+Grey consumption/damages remained conserved.
- PPC Yellow had one historical stock-shortfall day totaling 3,827 NOS. Its closing balance is zero for that day and the shortage is explicitly reported, not hidden as a negative balance.
- The stock statement RPC was invoked under an admin JWT context inside a rolled-back transaction and returned the expected eight bag rows and totals.
- December Invoice-wise v1 and v2 each returned 3,342 invoices, matching the direct Production count of 3,342 non-cancelled invoices (3,347 total less 5 cancelled).
- The Packing Plant dispatch-match RPC executed for 22-Dec and returned 36 non-cancelled dispatch rows. Weighbridge report, pending, product-summary, raw-material, and transaction RPCs executed for 22-Dec; the transaction report returned 54 rows and the pending report returned 16.
- Future Cement import function definition and existing grants were checked after correction.

### Additional Production ACL audit (22-Dec-2026)

- Enumerated public SECURITY DEFINER functions with effective anon EXECUTE grants. The inspected functions were delete_packing_bag_receipt, get_packing_plant_historical_stoppage_report, get_packing_plant_performance_report, get_transporter_day_wise_report, get_transporter_dispatch_report, and replace_pp_attendance_range (six functions).
- Inspected each definition. The two transporter reports require an active profile and their matching report permission (admin bypass as coded); the historical stoppage and performance reports require an active portal user; receipt deletion requires private.can_manage_packing_bags(); attendance replacement requires an authenticated active admin.
- No anonymous data access or mutation path was identified in these function bodies. This was a definition/ACL inspection, not a simulated anonymous JWT runtime test.
- No grants were changed. Revoking legacy anon EXECUTE grants requires a separate, explicitly approved permissions change and caller-compatibility check.

### Weighbridge transaction matching investigation (20–22-Dec-2026)

- Re-ran the Weighbridge completed, pending, product-summary, outside-gate, raw-material, and transaction report functions for 20, 21, and 22-Dec under an active Production admin JWT context in rolled-back transactions.
- Completed report returned 30 rows on each date. Pending returned 15, 15, and 16 rows. Product summary returned 172 completed product entries each day; outside-gate arrays were 0, 0, and 3 rows; trucks-under-loading arrays were 0, 0, and 6. Raw-material report returned 54, 43, and 13 rows.
- Transaction report returned 124 rows / 124 quantity matches on 20-Dec; 155 rows / 147 quantity matches on 21-Dec (6 NO MATCH and 2 TRUCK ONLY - REVIEW); and 54 rows / 33 quantity matches on 22-Dec (21 NO MATCH). No duplicate rows were excluded on these three dates.
- Investigation of the 21 unmatched 22-Dec passes found 17 passes with non-cancelled Cement Dispatch detail records for the same normalized vehicle within the date window (26 distinct invoice records in total). However, none of those 17 passes had a corresponding invoiced `report_saved_lines` record either by `line_key` or by `source_ref` invoice number. The other 4 passes had no nearby same-vehicle Cement detail in this cross-check.
- The current transaction RPC builds its candidates from `report_saved_lines` and only LEFT JOINs `cement_dispatch_details` by `line_key` to enrich invoice numbers. It therefore cannot see the 26 direct Cement Dispatch invoice records that are absent from `report_saved_lines`; the linked `cement_dispatch_details.vehicle_no` is not the issue by itself. This is a likely candidate-source coverage gap, not yet proof that all 17 passes should be matched. Candidate inclusion must preserve cancellation exclusion, product-group matching, quantity tolerance, and one-invoice-one-pass allocation.
- Current live function definition is preserved in [the transaction report SQL snapshot](snapshots/20261222_get_weighbridge_transaction_report_current.sql). No Production function change has been applied for this newly identified candidate-source gap. Expanding candidates to include eligible direct Cement Dispatch rows needs explicit approval and regression testing before application.

### Additional Weighbridge source audit (22-Dec-2026)

- Corrected read-only full-table audit: `private.cement_dispatch_details` has 123,372 rows and distinct invoice numbers, 123,272 distinct nonblank line keys, and 100 null/blank line-key rows. Grouped checks found zero duplicate nonblank line-key groups and zero duplicate invoice-number groups. The earlier 99-count difference was misinterpreted as duplicate-key excess; `COUNT(DISTINCT line_key)` excludes NULL and counts the blank string separately. The indexed `line_key` has no unique constraint; all 100 null/blank-key rows have blank vehicles and are already represented in `report_saved_lines` by normalized invoice number, so they cannot account for the observed truck-match candidate gap. Use invoice number as the direct candidate's stable allocation identity.
- For 19–23-Dec, 53 Cement invoice rows were absent from invoiced `report_saved_lines` by normalized invoice reference. All 53 had nonblank vehicles, valid positive quantities and dates, and none was in the cancellation table.
- These 53 rows produced 62 same-normalized-vehicle / same-product-group / ±1-day candidate-pass pairs across the inspected Weighbridge cohort: 40 distinct passes and 50 distinct invoices. Eighteen candidate pairs were within the existing 1% single-invoice quantity tolerance.
- For 22-Dec specifically, nine direct Cement invoice/pass pairs were within 1% in a focused read-only pair check. They are candidate pairs only, not confirmed report matches: full canonical-pass ordering, competing saved-line candidates, and one-invoice-one-pass allocation have not been simulated.
- A further bounded read-only diagnostic on 19–23-Dec returned 18 current `NO MATCH` passes and 164 eligible direct Cement invoice candidates. It found 18 vehicle/product/date candidate pairs; 8 were mutual-nearest one-to-one pairs within 1% (including 4 on 22-Dec). These are still candidate-only because the full multi-phase RPC allocation and five-invoice combinations were not simulated. The result is recorded in [the direct-Cement candidate allocation check](audits/20261222_weighbridge_direct_cement_candidate_allocation_check.md). The corrected line-key audit and regression requirements are recorded in [the audit plan](audits/20261222_weighbridge_transaction_candidate_coverage_plan.md). No Production RPC modification has been made for this issue.

## Data and deployment safeguards

- No Production business rows were updated, deleted, or backfilled.
- Historical Cement invoice amounts are not repaired because the original ERP invoice amount values are not present in a reliable source snapshot. The correction applies to future uploads.
- The Production Packing Bag usage-upload table currently contains 1,160 rows across 232 dates and 5 bag types, from 01-Apr through 18-Nov-2026 only. There are no actual uploads from 19-Nov through 03-Dec. The existing 18-Nov actual-history cutoff is intentionally retained; extending it to 03-Dec requires the missing actual usage records.
- The source branch is `fix/production-source-audit-2026-12-22`. Its PR remains draft and unmerged. The repository's starter portal has not been verified as the source of the live Production portal.
- The Vercel staging project has this branch-specific ignored-build-step command: `if [ "$VERCEL_GIT_COMMIT_REF" = "fix/production-source-audit-2026-12-22" ]; then echo "Skipping staging preview for the protected Production-improvement branch"; exit 0; else exit 1; fi`. Git integration deployment records for this branch ended in `CANCELED`, not `READY`; no staging preview was opened or used.
- No Production portal deployment, APK replacement, scheduler edit, or traffic switch was performed.

## Remaining work

These migrations are a completed first Production database correction set, not a sign-off of the entire Commercial Reports system. Remaining audit/implementation work includes the full Weighbridge report and matching regression matrix, historical bag usage reconciliation once the missing source records are supplied, any supported historical invoice-amount backfill, full portal source identification and UI changes, APK parity, and import-helper/scheduler verification. The existing 30-minute Production upload task remains untouched.


### Full Weighbridge direct-Cement allocation regression (22-Dec-2026)

- Ran a rollback-only test copy of the exact current Production transaction-report function. The baseline four-phase allocation ran unchanged first. Eligible direct Cement invoices were appended only afterwards; the same four phases were replayed only for rows still marked `NO MATCH`, while retaining the original invoice-use set.
- For 19–23-Dec, baseline returned 377 rows and 356 quantity matches, with 18 `NO MATCH`. The two-stage test returned the same 377 rows and 371 quantity matches: 15 of the 18 baseline unmatched passes resolved, and 3 remained unmatched.
- Full JSON payload comparison found zero changes to any previously matched or `TRUCK ONLY - REVIEW` row. Duplicate invoice allocations: 0. Cancelled invoice allocations: 0. The existing five-invoice combination cap, 1% tolerance, phase order and phase-4 review-only semantics were retained.
- The three remaining unmatched passes are 602145, 602146, and 602148 on 22-Dec. They have no same-truck dispatch candidate within ±1 day and remain unmatched; no cross-truck or product-forced match was introduced.
- A separate 18–24-Dec source-quality check found 168 missing-from-saved-lines direct Cement candidates, all with invoice number, vehicle, product code, and positive quantity. Product codes: OPC53B 60, OPC53H 47, PPCB 6, PPCH 53, PPCSUPERL 2. None matched the cancellation table by exact or normalized invoice number.
- A naïve experiment that appended direct Cement invoices before the original allocation was rejected: it changed 44 assignments, including previously matched rows. The accepted test design is two-stage, preserving the complete baseline output before trying direct candidates.
- Reproducible, executable rollback-only SQL harness: [full allocation regression](audits/20261222_weighbridge_direct_cement_full_allocation_regression.sql). Results and constraints: [regression report](audits/20261222_weighbridge_direct_cement_full_allocation_regression.md). The same harness was also run for 20–22-Dec: 333 baseline rows / 315 matches became 333 rows / 327 matches; 12 of 15 baseline NO MATCH rows resolved, 3 remained unmatched, and previously matched/review payload changes, duplicate allocations, and cancelled allocations were all zero.
- This is not Production implementation approval. No live RPC change has been made; a separate explicit approval is required before applying any RPC patch. Additional date cohorts and product/source mapping regressions remain required.


### Cement invoice / saved-line upload-path audit (22-Dec-2026)

- Production function definitions confirm `save_cement_dispatch_details` upserts only `private.cement_dispatch_details`. It does not write `report_saved_lines` or `report_import_lines`.
- The separate `stage_report_lines` RPC writes `private.report_import_lines`; `commit_report_lines` then transfers staged lines into `private.report_saved_lines` and deletes the staged rows. A successful Cement detail upsert alone does not guarantee a Weighbridge saved-line candidate exists.
- Fresh read-only 19–23-Dec check: 57 positive-quantity, nonblank-vehicle Cement invoice rows were absent from invoiced `report_saved_lines` by normalized invoice number; none matched a saved line by `line_key`; none were in the current staging table (zero staged rows at check time); none had blank line keys or duplicate line keys within this missing cohort.
- For 18–24-Dec, Cement detail rows contained no CLN/CLINKER products, no normalized invoice-number overlap with `clinker_dispatch_invoices`, and no active Clinker source-file period. This removes a cross-source overlap in that cohort only.
- This proves the Production database has separate write paths, but does not prove which RPC sequence the local v4.14 helper invoked. Its authoritative source is not present in the accessible GitHub repo. See [Cement upload-path audit](audits/20261222_cement_invoice_saved_line_upload_path_audit.md). Do not change helper or DB based on inference; inspect exact v4.14 source first.


### Android repository source-scope audit (22-Dec-2026)

- Inspected `gmrgstsolutions-netizen/sales-dispatch-reports-android` default branch. The current `MainActivity.java` authenticates, reads `report_uploads` / `report_summaries`, and calls report RPCs. It contains no calls to `save_cement_dispatch_details`, `stage_report_lines`, `commit_report_lines`, or `save_clinker_dispatch_details` and no `report_saved_lines` / `report_import_lines` references.
- Its `loadUploads()` method is upload-history display, not a client-side ERP upload path. The README's old workbook-upload wording does not match the inspected current MainActivity behavior.
- Gradle source settings are versionCode 61 / versionName 2.0.4 and the Production Supabase project URL; this does not establish which APK is currently installed or live. No APK was built or replaced.
- See [Android repository source-scope audit](audits/20261222_android_repository_source_scope_audit.md). The exact v4.14 ERP Import Helper source is still required to verify its upload sequence.


### Recovered v4.14 ERP Import Helper source audit (22-Dec-2026)

- Recovered the prior Library source files `erp_import_helper.py` and `direct_cloud_upload.py` (Production-configured v4.14 snapshot; hashes and provenance documented). The source confirms the six-workbook preflight and the exact Cement/Trade one-to-one guard. A mismatch stops before Production sign-in and before any RPC write.
- When invoice sets match, Trade/Non-Trade enriches only blank Cement operational fields. The helper calls `save_cement_dispatch_details`, `save_clinker_dispatch_details`, `save_under_loading_packslip_import`, `save_cancelled_dispatch_invoices`, and `save_scrap_sales`; it does **not** call `stage_report_lines` or `commit_report_lines`. Therefore this recovered helper writes Cement operational details without populating the separate saved-report-line tables used by Weighbridge transaction candidate selection.
- This source audit also documents the sequential, non-transactional RPC failure behavior and safe next steps. Static inspection only; no helper patch, Production RPC, data repair, portal/APK deployment, scheduler change, or staging access.
- See [recovered v4.14 Import Helper source audit](audits/20261222_recovered_v414_import_helper_source_audit.md).
