# Production Daily Stoppage correction — 18–20 December 2026

## Scope and approval
- Production Supabase project: `arimgpcocnbuumwfxkmp`.
- User approved removal of the two identified erroneous cancellation-marker batches.
- Preserve all cement and clinker dispatch invoices and quantities.
- Leave the general genuine-cancellation exclusion rule unchanged.
- Do not alter SQL function definitions, schema, grants, RLS, portal deployment, APK, or the scheduled 30-minute Import Helper.

## Exact marker batches removed
| Invoice date | Uploaded at (UTC) | Rows removed | Matching cement invoices | Matching clinker invoices |
|---|---|---:|---:|---:|
| 2026-12-18 | 2026-12-18 11:25:16.130963+00 | 122 | 122 | 0 |
| 2026-12-20 | 2026-12-21 03:24:27.441994+00 | 200 | 200 | 0 |
| **Total** | | **322** | **322** | **0** |

The guarded Production SQL checked the exact batch counts and invoice matches before deletion. It aborted unless both batches contained exactly 122 and 200 rows, every marker matched a cement dispatch invoice for the same invoice date, and none matched a clinker dispatch invoice. Only rows matching the exact invoice-date and uploaded-at pairs above were deleted.

## Post-change verification
Read-only Production checks after deletion:

| Date | Cancellation markers remaining | Cement dispatch rows | Cement MT | Clinker dispatch rows | Clinker MT |
|---|---:|---:|---:|---:|---:|
| 2026-12-18 | 0 | 186 | 4,632.46 | 52 | 1,846.30 |
| 2026-12-19 | 0 | 210 | 4,591.92 | 46 | 1,667.06 |
| 2026-12-20 | 0 | 200 | 4,810.66 | 61 | 2,211.16 |

The dispatch row counts and quantities remain present and unchanged. The 19-Dec cancellation batch had already been corrected separately; this check confirms zero cancellation markers for all three dates.

## Report logic and operational impact
- The existing Daily Stoppage report obtains dispatch totals through the existing stoppage report source, which excludes invoices with matching cancellation markers. Removing only these erroneous markers allows the preserved dispatch invoices to contribute again.
- Genuine cancellation exclusion logic was not changed. Genuine cancellation rows outside the two exact batches were not targeted.
- No production report RPC/function definition or schema was modified.
- No portal deployment or APK build/install was performed.
- The 30-minute Production ERP Import Helper and its scheduled task were not changed or interrupted.

## Remaining verification
The database-level marker and dispatch checks are complete. The authenticated Production portal's rendered Daily Stoppage report still needs a user-side refresh and visual confirmation for 18, 19, and 20 December 2026.
