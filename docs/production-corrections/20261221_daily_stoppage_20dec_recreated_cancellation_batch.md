# Production correction: 20-Dec-2026 daily stoppage cancellation markers

Date: 21-Dec-2026  
Environment: Production Supabase project `arimgpcocnbuumwfxkmp`  
Approval: User explicitly approved deletion of the exact newly re-created batch before execution.

## Finding

The daily stoppage report excluded all cement dispatch contribution for 20-Dec because 200 cancellation markers had been reinserted with a blank `invoice_type`. The batch was identified by both invoice date and upload timestamp:

- `invoice_date = 2026-12-20`
- `uploaded_at = 2026-12-21 03:55:43.594682+00`
- 200 rows; all 200 had blank `invoice_type`
- All 200 invoice numbers matched same-day cement dispatch rows
- No same-day clinker invoice matched

This batch was distinct from the earlier 20-Dec batch already corrected.

## Approved action

Deleted only rows matching the exact invoice date, exact upload timestamp, and blank `invoice_type`. The SQL used a transactional guard and aborted unless it found exactly 200 rows, all blank invoice types, 200 same-day cement matches, and zero same-day clinker matches. It also aborted unless exactly 200 rows were deleted.

No cement dispatch or clinker dispatch rows were deleted or updated.

## Post-change verification

Read-only Production verification returned:

| Check | Result |
|---|---:|
| Rows remaining in the exact approved batch | 0 |
| All cancellation markers for 20-Dec remaining | 0 |
| 20-Dec cement dispatch rows | 200 |
| 20-Dec cement dispatch quantity | 4,810.66 MT |
| 20-Dec clinker dispatch rows | 61 |
| 20-Dec clinker dispatch quantity | 2,211.16 MT |

## Scope and limitations

- This correction changed only the exact 200 cancellation-marker rows approved by the user.
- No function, schema, grants, RLS, portal deployment, APK, Import Helper, or Windows scheduled task was changed.
- The 30-minute Production upload process was not modified.
- The authenticated portal report itself could not be invoked from the database tool context; therefore portal rendering after correction remains to be confirmed by an authorized portal user.
- The recurrence indicates that the source cancellation upload or its import path should be traced separately. No upload workflow or business logic was changed as part of this correction.
