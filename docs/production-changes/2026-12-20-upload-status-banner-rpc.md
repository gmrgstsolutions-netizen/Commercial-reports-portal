# Production change record — upload-status banner RPC

Date: 2026-12-20  
Supabase project: `arimgpcocnbuumwfxkmp` (Production)  
Function: `public.get_latest_data_upload_details()`  
Approval: Explicit user approval received in this conversation.

## Applied scope

Applied only the isolated upload-status banner function update. The function continues to require an active profile and retains its existing `SECURITY DEFINER` setting and fixed search path.

The returned JSON now includes:
- `dispatch_uploaded_at`: greatest timestamp from `public.report_uploads`, `private.cement_dispatch_details.updated_at`, `private.clinker_dispatch_invoices.imported_at`, and `private.dispatch_under_loading_current.uploaded_at`.
- `scrap_uploaded_at`: latest `private.scrap_sales.uploaded_at`.
- `weighbridge_uploaded_at`: latest `private.weighbridge_upload_log.uploaded_at`.
- `uploaded_at` and `report_type`: latest overall dispatch or weighbridge timestamp and its category, preserving the existing response fields.

## Verification

After applying, `pg_get_functiondef` confirmed the Production function body, `SECURITY DEFINER`, and search path. A read-only timestamp query confirmed the underlying source timestamps were newer than the generic `report_uploads` timestamp:

| Source | Latest timestamp (UTC) |
|---|---|
| Generic report uploads | 2026-12-20 10:35:47 |
| Cement dispatch source | 2026-12-20 15:58:20 |
| Clinker dispatch source | 2026-12-20 15:58:22 |
| Under-loading source | 2026-12-20 15:58:22 |
| Scrap sales source | 2026-12-20 15:58:25 |
| Weighbridge upload log | 2026-12-20 11:35:33 |

An authenticated end-to-end RPC invocation from the Android app has not yet been performed. The APK source already reads the new `scrap_uploaded_at` field and polls the RPC every five minutes while the app is resumed; the build workflow/artifact status must be checked separately before claiming a releasable APK.

## Explicitly not changed

- No report data rows, report RPCs, tables, schema, grants, RLS policies, or Import Helper settings.
- No Production portal deployment or Android APK installation/release.
- No staging migration or traffic switch.
- Existing scheduled 30-minute Production Import Helper uploads were not modified.

## Source

The matching SQL is versioned at `supabase/migrations/20261220170000_update_upload_status_banner_rpc.sql`.
