# Product-wise Dispatch source update — 20 December 2026

Branch: `work/production-dispatch-read-path-audit`

## Source changes
- `starter/andhra-cements-portal/src/main.jsx`
  - Product-wise Dispatch now requests the approved upload-status RPC and uses `dispatch_uploaded_at` as report metadata.
  - It requests the new `get_product_wise_under_loading_summary(p_date)` RPC and merges quantities/truck counts by normalized product code only when the snapshot date equals the selected report date.
  - Products present only in the current Under-Loading snapshot are retained as rows with zero dispatch quantities.
  - If the new Under-Loading RPC is not yet installed in Production, the existing dispatch report remains available and the UI flags the pending source rather than failing the entire report.
- `starter/andhra-cements-portal/src/CommercialReportLayout.jsx`
  - Product-wise Dispatch now displays the latest dispatch upload timestamp formatted explicitly in Asia/Kolkata.
  - It displays a clear note when the Under-Loading RPC is not yet available.

## Commits
- `f9c88a2d053bf4dbbb3fc0b553f33870f6006050` initial Under-Loading merge.
- `caaf8e809fdf54776ba9d26e472c06892e351883` graceful fallback while RPC is not yet deployed.
- `239aa8bd162753083312788831726644b7c01f99` IST timestamp display.

## Production deployment dependencies
The UI calls `public.get_product_wise_under_loading_summary(date)`, whose SQL definition is in `docs/sql-drafts/20261220_product_wise_underloading_current_snapshot_DRAFT_NOT_FOR_EXECUTION.sql`. This RPC is not applied to Production. Until separately approved and applied, the report will show dispatch quantities and current timestamp, but Under-Loading columns remain unavailable through this new path.

The upload timestamp uses `public.get_latest_data_upload_details()`, which was separately approved and already applied to Production.

## Clinker Customer report
No Clinker helper SQL was applied. The live helper remains legacy-quantity-based. The hybrid-source SQL in `docs/sql-drafts/20261220_production_dashboard_sync_repairs_DRAFT_NOT_FOR_EXECUTION.sql` still requires isolated PostgreSQL regression testing for:
- current-source invoice uniqueness and duplicate handling;
- legacy-only rows without double-counting;
- vehicle normalization and exact/split-load customer matching;
- cancelled invoice matching;
- date boundaries (FY start, month start, report date);
- authenticated admin/viewer permission behaviour and unchanged JSON response shape.

## Validation status
Source changes were reviewed against the existing ProductWise renderer contract (`under_loading_qty`, `loading_truck_count`) and the live Production RPC signatures. No package test script is configured; the portal package exposes only `vite build`. A build has not yet been run in this step.

## Safety
No Production function, table, data, grant, RLS policy, portal deployment, APK, Import Helper configuration, or Windows scheduled task was changed. The 30-minute Production Import Helper remains undisturbed. Staging remains paused.
