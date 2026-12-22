# Uploader dispatch upload options — 2026-12-22

## Issue
The Production Dispatch Upload Centre rendered the legacy Cement Dispatch and Clinker Dispatch selectors for every non-admin role. The six-report upload component was restricted to Admin, even though its existing parser and save paths already support Under Loading / Packslip Details and Trade / Non-Trade enrichment.

## UI correction
- Admin continues to use the existing six-report individual/combined upload component.
- The active `uploader` role now sees all four individual workbook selectors together on one screen: Cement Dispatch, Clinker Dispatch, Under Loading / Packslip Details, and Trade / Non-Trade details.
- The uploader can select the four workbooks in one session and submit the selected reports together, using the same validation/review/save workflow as Admin, but without the combined six-worksheet workbook selector.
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
The uploader screen was changed to render all four approved workbook selectors together. The new build and deployment must pass, followed by a signed-in browser test.
