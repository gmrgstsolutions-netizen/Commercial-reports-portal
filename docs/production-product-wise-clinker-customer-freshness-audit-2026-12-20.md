# Production dispatch report freshness audit — 20 December 2026

## Scope
Read-only inspection of Production Supabase project `arimgpcocnbuumwfxkmp` and the portal source branch `work/production-dispatch-read-path-audit`. No Production schema, functions, data, grants, RLS, portal deployment, APK, or Import Helper settings were changed.

## Findings

### Product-wise Dispatch
- Live `public.get_state_district_report(date)` already reads cement dispatch quantities from `private.cement_dispatch_details` and clinker totals from `private.clinker_dispatch_invoices`.
- It does **not** return Under-Loading columns or join the latest `private.dispatch_under_loading_current` snapshot. The portal's `CommercialReportLayout.jsx` ProductWise renderer already expects `under_loading_qty` and `loading_truck_count`, but the live RPC does not supply them.
- The latest Production Under-Loading snapshot is for 20-Dec-2026: 43 rows, 1,111.00 MT, uploaded at 2026-12-20 16:29:37 UTC (21:59:37 IST).
- Source-controlled draft `docs/sql-drafts/20261220_product_wise_underloading_current_snapshot_DRAFT_NOT_FOR_EXECUTION.sql` defines `public.get_product_wise_under_loading_summary(date)`. It is a separate RPC and has not been applied. The portal must call it and merge only when the snapshot date matches the report date; preserve historical fallback behaviour.

### Clinker Sales — Customer-wise
- Live `public.get_clinker_customer_report(date)` delegates to `private.clinker_customer_report_data(date)`.
- The private helper remains legacy-quantity-based on `private.report_saved_lines`; dedicated `private.clinker_dispatch_invoices` is only used for customer enrichment. This is why the report can remain stale while the Import Helper updates the dedicated clinker source.
- The source-controlled hybrid current-source proposal is in `docs/sql-drafts/20261220_production_dashboard_sync_repairs_DRAFT_NOT_FOR_EXECUTION.sql`. It combines dedicated clinker rows with unmatched legacy-only rows and excludes cancelled invoices. It remains a draft, not a Production change.

### Product-wise report timestamp
Production source timestamps on 20-Dec-2026:
- Generic `public.report_uploads`: 16:05:47 IST.
- Cement dedicated source: 21:59:35 IST.
- Clinker dedicated source: 21:59:36 IST.
- Under-Loading current snapshot: 21:59:37 IST.

Therefore 16:05 is the generic report-upload log time and is stale for the current Import Helper source updates. The already-approved `public.get_latest_data_upload_details()` Production RPC returns the latest dispatch source timestamp across generic upload, cement, clinker, and Under-Loading sources. Product-wise report UI must display its `dispatch_uploaded_at` value (converted to Asia/Kolkata) rather than reading `report_uploads` directly or using the generic upload time.

## Required implementation and gates
1. Update portal Product-wise report loader to call the new Under-Loading snapshot RPC, merge per-product MT and truck counts when snapshot date matches, and preserve historical report rows when it does not.
2. Update the report timestamp label to use `dispatch_uploaded_at` from the approved upload-status RPC, formatted in Asia/Kolkata.
3. Apply the reviewed hybrid source logic to `private.clinker_customer_report_data(date)` only after isolated PostgreSQL regression tests cover date, quantity, normalized vehicle matching, customer grouping, split-load matching, and cancelled invoices.
4. Run authenticated admin/viewer contract tests and portal build/tests.
5. Obtain separate explicit approval before applying either the new Under-Loading RPC or replacing the Clinker helper in Production. Source commits do not deploy Production.

## Safety
The existing 30-minute Production Import Helper was not interrupted or changed. Staging remains paused. No Production modifications were made during this audit.
