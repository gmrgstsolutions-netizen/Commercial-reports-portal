# Production Daily Stoppage correction — 16, 17 and 21 December 2026

Date: 2026-12-21
Environment: Production Supabase project `arimgpcocnbuumwfxkmp`
Branch: `work/production-dispatch-read-path-audit`

## Approval and scope

The user explicitly approved deletion of the three exact cancellation-marker batches identified by the read-only audit. This correction was limited to `private.cancelled_dispatch_invoices`; it did not modify dispatch data, report functions, schema, grants, RLS, portal code, APK, deployment, or the scheduled ERP Import Helper.

## Guard conditions applied

A guarded SQL block aborted unless all of the following held:

- Exactly 423 rows existed across the three approved `(invoice_date, uploaded_at)` batch pairs.
- All 423 rows had blank `invoice_type`.
- All 423 invoice numbers matched same-day rows in `private.cement_dispatch_details`.
- Zero invoice numbers matched same-day invoice/dispatch dates in `private.clinker_dispatch_invoices`.
- The delete affected exactly 423 rows.

Exact approved batches:

| Invoice date | Exact uploaded_at (UTC) | Rows |
|---|---|---:|
| 2026-12-16 | 2026-12-17 18:24:11.719761+00 | 176 |
| 2026-12-17 | 2026-12-18 11:25:16.130963+00 | 202 |
| 2026-12-21 | 2026-12-21 03:24:27.441994+00 | 45 |
| **Total** | | **423** |

## Verification

- The post-delete query returned no remaining rows for any of the three exact batch pairs.
- Cement dispatch rows and quantities remained present and unchanged:

| Dispatch date | Cement rows | Cement MT |
|---|---:|---:|
| 2026-12-16 | 176 | 4,183.44 |
| 2026-12-17 | 202 | 4,854.42 |
| 2026-12-21 | 45 | 1,085.36 |

- No clinker rows were deleted or changed.
- The other 105 cancellation markers from the broader historical audit were not touched; they remain subject to their own evidence review.
- Existing 30-minute Production Import Helper uploads and Windows Task Scheduler configuration were not modified.

## Expected report effect and limitation

The Daily Stoppage report's dispatch aggregation excludes invoices with a matching cancellation marker. Removing these specifically misclassified markers should allow the matching cement dispatch quantities to contribute again. The authenticated portal RPC/rendering still requires a user-side check; this database correction alone does not establish that the displayed report has refreshed.
