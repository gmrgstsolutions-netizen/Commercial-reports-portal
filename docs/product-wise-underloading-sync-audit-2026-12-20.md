# Product-wise Dispatch under-loading sync audit — 20 December 2026

## Finding

The Android Product-wise Dispatch report combines two different paths:

1. Dispatch quantities are fetched from `public.get_state_district_report(date)`, which reads the current dedicated cement/clinker invoice tables.
2. Under-Loading quantity, loading truck count and carrier codes are fetched from `public.report_summaries` filtered by the selected `report_uploads.id`.

The scheduled Import Helper's latest Under-Loading upload writes the current snapshot to `private.dispatch_under_loading_current`. The Product-wise report does not read this current snapshot, so the dispatch columns can be current while the Under-Loading section remains tied to the older generic upload record.

Android source evidence: `MainActivity.loadSummaries(Upload)` reads `report_summaries?select=product_code,product_name,under_loading_qty,loading_truck_count,carrier_codes&upload_id=eq.<id>`, then merges those values into the current `get_state_district_report` product rows. The Under-Loading panel renders `Summary.loading`, `Summary.trucks`, and `Summary.carriers`.

## Production read-only evidence

Latest current snapshot at audit time:
- File: `03_Under_Loading.xls`
- Uploaded: 20-Dec-2026 16:29:37 UTC (21:59:37 IST)
- Packslip business date: 20-Dec-2026
- Rows: **43**
- Quantity: **1,111.00 MT**

Current snapshot by item code:

| Product | Packslips | Distinct trucks | Under-loading MT |
|---|---:|---:|---:|
| CLN | 3 | 3 | 105.00 |
| OPC53B | 23 | 16 | 630.50 |
| OPC53H | 6 | 5 | 128.00 |
| PPCB | 1 | 1 | 35.00 |
| PPCH | 9 | 7 | 197.50 |
| PPCSUPERL | 1 | 1 | 15.00 |
| **Total** | **43** | **33 product/truck combinations** | **1,111.00** |

The current table has 43 source rows and 1,111 MT. The legacy allocated snapshot selected by the live `get_under_loading_report(date)` has 36 rows and 1,128 MT. That RPC is a separate detailed truck report; it still reads `report_saved_lines` kind='allocated'. The Product-wise report's direct stale source is `report_summaries`, not that detailed RPC.

## Proposed repair

A new read-only RPC draft is provided at:
`docs/sql-drafts/20261220_product_wise_underloading_current_snapshot_DRAFT_NOT_FOR_EXECUTION.sql`

Proposed function: `public.get_product_wise_under_loading_summary(date)`.

- Applies the existing viewer date-access assertion and active viewer/admin role check.
- Reads only `private.dispatch_under_loading_current`.
- Returns `snapshot_date`, `snapshot_uploaded_at`, and product aggregates: `product_code`, `under_loading_qty`, distinct `loading_truck_count`, and normalized `carrier_codes`.
- Returns an empty product array when the current snapshot date does not match the selected Product-wise report date. The Android app retains the legacy upload-linked values for historical dates.
- For the matching latest business date, Android replaces the old upload-linked loading map with the current snapshot map, preventing stale products/carrier details from leaking into today's report.
- The existing dispatch RPC and its JSON contract remain unchanged.
- PPCSUPERL is returned as its own product code and participates in the existing PPC group in the Product-wise display.

## Android source change

Committed to branch `fix/production-dispatch-live-dates-apk`:
- `MainActivity.loadSummaries(Upload)` now calls the proposed RPC for the current India business date.
- It switches to the current snapshot only when the RPC's `snapshot_date` matches the selected dispatch date.
- Historical dates keep their upload-linked `report_summaries` values.
- If the new RPC is not yet installed, the app falls back to the existing values; the dispatch report itself still loads.

Commits:
- Android source: `d2f5500a60c46d42ec2fcd05fc3874cd113f16fb`
- Android version bump: `2d5126e51cc28839514cbf4903f0a3bc6819b87e` (versionCode 78 / versionName 2.2.1)

## Validation and release gates

- Production checks were SELECT/catalog reads only.
- The source aggregation was reconciled by product code, total quantity, distinct truck count and carrier code.
- The new RPC has not been applied to Production and has not yet been run in an isolated PostgreSQL instance.
- Android build/runtime verification for 2.2.1 is pending.
- No Production DB, portal deployment, APK release/install, Import Helper configuration, or 30-minute schedule was changed.
- Before applying the RPC: run isolated tests for matching current date, non-matching historical date, empty snapshot, active viewer/admin, inactive profile and date-access denial; verify function ACLs and fixed search_path. Obtain separate explicit approval for the exact Production function application.
