# Production historical coverage audit — 20-Dec-2026

Scope: read-only inspection of Production Supabase project `arimgpcocnbuumwfxkmp`. No Production rows, schema, RPCs, policies, or storage objects were changed.

## Verified source coverage

| Dataset / date basis | Rows | Earliest | Latest |
|---|---:|---:|---:|
| `private.cement_dispatch_details.dispatch_date` | 123,066 | 2023-04-12 | 2026-12-20 |
| `public.report_uploads.report_date` | 1,349 | 2023-04-12 | 2026-12-20 |
| `private.scrap_sales.invoice_date` | 873 | 2023-05-25 | 2026-12-19 |
| `public.packing_plant_grade_performance_daily.business_date` | 10,664 | 2023-04-01 | 2026-11-23 |
| `public.packing_plant_historical_stoppage_reason_daily.business_date` | 7,007 | 2023-05-02 | 2026-11-30 |
| `private.clinker_dispatch_invoices.dispatch_date` | 8,643 | 2026-04-01 | 2026-12-20 |
| `private.clinker_dispatch_source_files` period | 1 file | 2026-04-01 | 2026-10-14 |
| `private.weighbridge_completed.dc_date` | 86,117 | 2026-01-01 | 2026-12-19 |
| `private.weighbridge_completed.first_date` | 86,117 | 2026-03-01 | 2026-12-19 |
| `private.weighbridge_completed.second_date` | 86,117 | 2026-03-31 | 2026-12-19 |
| `private.weighbridge_outside_gate.dc_date` | 0 | — | — |
| `private.weighbridge_under_loading.report_date` | 9 | 2026-12-18 | 2026-12-19 |
| `private.dispatch_under_loading_source_files` period | 40 | 2026-12-17 | 2026-12-20 |
| `public.packing_plant_historical_stoppage_summary_daily.business_date` | 214 | 2026-04-01 | 2026-10-31 |
| `public.pp_shifts.business_date` | 26 | 2026-11-24 | 2026-12-19 |
| `public.pp_packslip_timestamps.packslip_date` | 3,745 | 2026-11-01 | 2026-11-23 |
| `public.pp_bag_counting_sessions.business_date` | 8,259 | 2026-04-04 | 2026-11-26 |
| `public.packing_bag_receipts.receipt_date` | 126 | 2026-04-01 | 2026-12-13 |
| `public.packing_bag_usage_uploads.usage_date` | 1,160 | 2026-04-01 | 2026-11-18 |
| `public.packing_bag_opening_balances.financial_year_start` | 8 | 2026-04-01 | 2026-04-01 |

## Implications for report screens

- Date controls can permit selection from 1-Apr-2023, but the UI must show empty / unavailable results where a source has no rows.
- Cement, Scrap Sales, Packing Plant grade performance, and historical stoppage-reason datasets contain records from 2023.
- The checked Production clinker invoice table starts 1-Apr-2026. Do not imply clinker invoice history before that date without locating and validating another authoritative source.
- The checked Weighbridge completed table starts 1-Jan-2026; the outside-gate table is empty; under-loading data begins 18-Dec-2026. Do not fabricate earlier weighbridge rows.
- Packing Bag opening balances, receipts, and usage currently begin 1-Apr-2026. The 2023 date selector must not imply that bag stock history exists before the configured baseline.
- Packing Plant has several different historical datasets with different start dates. Grade performance history begins 1-Apr-2023, historical reason detail begins 2-May-2023, and current shift/register records begin later. Reports must identify their underlying dataset and not substitute one series for another.

## Implementation safeguards

- APK date picker and range picker allow dates from 1-Apr-2023 while retaining the user's configured date-access end/start constraints.
- APK product-wise Dispatch can call `get_state_district_report(p_date)` directly for the selected date; it no longer requires a matching `report_uploads` row to exist for that date.
- APK financial-year selector includes FY 2023-24 and later.
- Replacement portal date inputs include a 1-Apr-2023 lower bound for report filters.
- These are source-branch changes only. The live Production portal, Production APK release, Production Supabase, and scheduled Import Helper are unchanged.
- The portal repository's `starter/andhra-cements-portal` is a separate replacement starter, not the editable source of the active live ChatGPT Site. Dispatch/Weighbridge parity and end-to-end role testing remain release gates.

## Next verification

1. Check all report RPC definitions for their own hard-coded lower bounds, row limits, and permission checks.
2. Compare each report's output with its authoritative source for representative 2023, 2024, 2025, and 2026 dates.
3. Add paging or explicit row-limit messaging to invoice-level tables where applicable.
4. Test Viewer custom date permissions and Admin all-date access in the APK and replacement portal.
5. Do not merge, deploy, apply migrations, or publish APK without explicit approval.

## Report RPC security review (read-only)

The checked Production report RPCs are mostly `SECURITY DEFINER` functions. Authenticated execute permission and client-side date-picker restrictions are not sufficient substitutes for server-side role and date-range enforcement.

- `get_invoice_wise_report_v2`, `get_scrap_invoice_wise_report_v2`, `get_weighbridge_transaction_report`, and `get_weighbridge_raw_material_report` contain authentication/profile/role checks, but the inspected definitions do not call `private.assert_viewer_date_access`. Their server-side date-range permission enforcement therefore remains unverified and must be reviewed before release.
- `get_packing_plant_daily_stoppage_report`, `get_packing_plant_integrated_report`, `get_packing_plant_performance_report`, and `get_packing_plant_stoppage_report` are `SECURITY DEFINER` functions whose inspected definitions did not contain `auth.uid()`, profile, role, or the viewer-date guard. This is a release-blocking authorization concern until the exact grant/policy model and intended roles are verified.
- `get_packing_plant_performance_report` currently has EXECUTE privilege for `anon` as well as `authenticated` in the inspected Production grants. Do not expose this function in a public/unauthenticated context. Do not change grants or function definitions without explicit Production approval.
- Several other daily report functions do call the viewer-date guard. Each RPC still requires a per-function review; this audit is not a blanket security certification.

No function definitions, grants, or RLS policies were changed. A reviewed, additive SQL migration and authenticated Admin/Uploader/Viewer tests are required before release.
