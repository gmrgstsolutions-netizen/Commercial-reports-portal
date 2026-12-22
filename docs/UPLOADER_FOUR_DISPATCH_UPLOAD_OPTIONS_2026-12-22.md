# Uploader dispatch upload options — 2026-12-22

## Issue
The Production Dispatch Upload Centre rendered the legacy Cement Dispatch and Clinker Dispatch selectors for every non-admin role. The six-report upload component was restricted to Admin, even though its existing parser and save paths already support Under Loading / Packslip Details and Trade / Non-Trade enrichment.

## UI correction
- Admin continues to use the existing six-report individual/combined upload component.
- The active `uploader` role now receives a four-option dropdown: Cement Dispatch, Clinker Dispatch, Under Loading / Packslip Details, and Trade / Non-Trade details.
- The uploader chooses the report type, selects its workbook, and can move to another dropdown option without losing a previously selected workbook during the same component session. This permits selecting Cement and Trade / Non-Trade together for invoice matching/enrichment.
- Trade / Non-Trade remains enrichment-only and cannot be saved alone. Its invoice set must match Cement when both are selected.
- The uploader component is explicitly scoped to the four approved dispatch kinds and does not render the combined six-report workbook selector.
- Other non-admin roles retain the previous two-option Cement / Clinker screen; this avoids expanding dispatch uploader permissions for unrelated roles.

## Preserved behavior
- Existing parser validations, duplicate checks, row limits, invoice reconciliation, save RPCs, and per-RPC reconciliation warnings are reused unchanged.
- No Supabase schema, RPC, grant, RLS, role, or production data changes are included.
- No Import Helper or Windows Task Scheduler changes are included.
- No APK changes are included.
- Staging remains untouched.

## Verification status
Source-level routing and allowed-kind filters were inspected. A successful GitHub Actions production Pages build and a signed-in browser test are still required before calling the live UI correction verified.
