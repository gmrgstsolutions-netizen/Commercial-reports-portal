# Product-wise Dispatch source update — 20 December 2026

Branch: `work/production-dispatch-read-path-audit`

## Source changes
- `starter/andhra-cements-portal/src/main.jsx`
  - The primary App `loadDispatch()` path now requests the approved upload-status RPC and uses `dispatch_uploaded_at` as Product-wise report metadata.
  - It requests the new `get_product_wise_under_loading_summary(p_date)` RPC and merges quantities/truck counts by normalized product code only when the snapshot date equals the selected report date.
  - Products present only in the current Under-Loading snapshot are retained as rows with zero dispatch quantities.
  - If the new Under-Loading RPC is not yet installed in Production, the existing dispatch report remains available and the UI flags the pending source rather than failing the entire report.
  - Upload-status RPC failure is also handled without suppressing dispatch data, with an explicit UI warning.
- `starter/andhra-cements-portal/src/CommercialReportLayout.jsx`
  - Product-wise Dispatch now displays the latest dispatch upload timestamp formatted explicitly in Asia/Kolkata.
  - It displays a clear note when the Under-Loading RPC is not yet available.

## Commits
- `f9c88a2d053bf4dbbb3fc0b553f33870f6006050` initial Under-Loading merge.
- `caaf8e809fdf54776ba9d26e472c06892e351883` graceful fallback while RPC is not yet deployed.
- `239aa8bd162753083312788831726644b7c01f99` IST timestamp display.
- `aa83bfc9ca179254f51e97a39ddaef7daf97a183` primary portal `loadDispatch()` integration (the earlier loader integration was not on the main report-rendering path).
- `0f05a21b660a3172dd2b8c8b6320039d06e1d714` explicit upload-status fallback warning.
- `8d1b171e8fd0a041481a74025b5103e4461bd549` removed a potentially multiplying direct join from the Clinker hybrid SQL draft.
- `b065906b0e570426b2c45809e824ae249d67f73f` updated this audit record.
- `618bd30272b516e37668ed46f335ae02524da415` added a versioned candidate migration for the hybrid Clinker helper; it is explicitly not for Production execution.
- `5e2649ae1d27645109bae14c31f1de2d65fcfece` added invoice-identity exclusion to the candidate migration's legacy anti-join.
- `056b451122d28b5b2bc83dc622b671b08426d6ff` added split-load aggregate exclusion to prevent a legacy combined-quantity row from duplicating multiple dedicated invoices.
- `80039e0bb7ca778f0765fb298cac20431fedef17` aligned the SQL draft with split-load protection.
- `e519547e4f1da7404fa8a1bc40503a17111bdb72` refreshed the Clinker audit with the split-load regression finding.
- `daf2376676fd0e4248b9f2da6ccf734dda81caba` excluded cancelled dedicated invoices from exact, split-load and customer enrichment matching.
- `b7be938332f54ea659e6f5330609a36298eaa9aa` synchronized the dashboard SQL draft.
- `67b3c799707e12d15a9dbf8c92325bfd2184980d` aligned the SQL draft with the candidate migration.
- `ea492a3d03b71017c95e9dcd5523340fbaf6ea7c` recorded the read-only live Clinker comparison.
- `c87943ddab81a534f31d0d175612120b5cc22af4` added a branch-specific build-only GitHub Actions workflow; it does not deploy.

## Production deployment dependencies
The UI calls `public.get_product_wise_under_loading_summary(date)`, whose SQL definition is in `docs/sql-drafts/20261220_product_wise_underloading_current_snapshot_DRAFT_NOT_FOR_EXECUTION.sql`. This RPC is not applied to Production. Until separately approved and applied, the report will show dispatch quantities and current timestamp, but Under-Loading columns remain unavailable through this new path.

The upload timestamp uses `public.get_latest_data_upload_details()`, which was separately approved and already applied to Production.

## Clinker Customer report

See `docs/clinker-customer-live-read-audit-2026-12-20.md` for the read-only comparison of live and candidate totals, source composition, access checks and validation gates. For 20-Dec-2026, candidate totals are 2,034.88 MT on-date, 32,183.62 MT MTD and 379,488.18 MT FY YTD, versus the live legacy helper's 1,253.60 MT, 30,375.98 MT and 377,680.54 MT respectively. The unmatched legacy component is 65,530.50 MT (1,817 rows) after invoice identity, exact vehicle/date/quantity, split-load aggregate and cancellation exclusions; this still must be confirmed with Commercial before applying the candidate. Cancelled dedicated invoices are also excluded from customer-name enrichment so a cancelled invoice cannot supply a customer match.
No Clinker helper SQL was applied. The live helper remains legacy-quantity-based. Read-only Production inventory checks found 8,665 dedicated Clinker invoice rows, no duplicate normalized invoice groups, 10,436 FY legacy Clinker rows, 8,614 legacy rows matching a dedicated row by date/quantity/normalized vehicle, and 1,822 legacy-only rows. No duplicate dedicated date/quantity/normalized-vehicle groups were found in the current snapshot. The hybrid-source SQL in `docs/sql-drafts/20261220_production_dashboard_sync_repairs_DRAFT_NOT_FOR_EXECUTION.sql` retains unmatched legacy rows to avoid dropping history, and its direct legacy-to-dedicated row join was removed to avoid future row multiplication. It still requires isolated PostgreSQL regression testing for:
- current-source invoice uniqueness and duplicate handling;
- legacy-only rows without double-counting;
- vehicle normalization and exact/split-load customer matching;
- cancelled invoice matching;
- date boundaries (FY start, month start, report date);
- authenticated admin/viewer permission behaviour and unchanged JSON response shape.

## Validation status
Source changes were reviewed against the exact Under-Loading draft JSON contract (`snapshot_date`, `snapshot_uploaded_at`, `products[]`) and the existing ProductWise renderer contract (`under_loading_qty`, `loading_truck_count`). The main report-rendering path was checked and corrected to use the merge; the earlier integration was in a separate loader and did not cover the primary App `loadDispatch()` path. The portal package exposes `vite build` only. A local build could not be run because this environment has no GitHub network access; the existing GitHub build workflows are not configured to trigger on this working branch, and no workflow run was available for the latest commit. GitHub Actions build run `50654111948` for commit `6886fa1bff3afb3d970e0e08badd3ea4b586ffd1` completed successfully. It ran the branch-specific build-only workflow and did not deploy. The latest subsequent SQL-only candidate migration edits do not change portal build inputs; the branch workflow will run again on this documentation commit. The Clinker hybrid SELECT body was separately submitted to Production as `EXPLAIN (COSTS OFF)` only; PostgreSQL parsed and planned it successfully, with no data execution or database mutation. This validates SQL syntax/planning against the live schema, not correctness of returned report totals. No fixture DML, function replacement, grant, or deployment was run.

## Safety
No Production function, table, data, grant, RLS policy, portal deployment, APK, Import Helper configuration, or Windows scheduled task was changed. The 30-minute Production Import Helper remains undisturbed. Staging remains paused.
