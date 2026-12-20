# Production change record — automatic dispatch flash banner

**Date:** 20 December 2026  
**Supabase project:** `arimgpcocnbuumwfxkmp`  
**Function:** `public.get_app_flash_messages()`  
**Approval:** User explicitly approved applying only this function after reviewing the isolated SQL draft.

## Change applied

Replaced the three automatic Cement/Clinker aggregation paths (today, highest/lowest day in current month, highest/lowest month in current financial year) to use the dedicated current Import Helper source tables:

- Cement: `private.cement_dispatch_details`
- Clinker: `private.clinker_dispatch_invoices`
- Cancelled invoice exclusion: `private.cancelled_dispatch_invoices`

The existing function signature and JSON shape are preserved. The active-profile check, `SECURITY DEFINER`, fixed search_path, configured Cement/Clinker targets, automatic/manual message priorities/styles, and manual message aggregation remain intact.

## Verification

- Production migration applied successfully as `update_app_flash_messages_to_live_dispatch_sources` (migration version `20261220162224`).
- Read-back of `pg_get_functiondef('public.get_app_flash_messages()')` confirms the new dedicated source tables and cancellation filter.
- Read-back confirms `SECURITY DEFINER`, fixed `search_path`, and active-profile check are preserved.
- The function no longer references legacy `private.report_saved_lines`.
- Read-only source totals for the current India-local date at verification: Cement **4,099.72 MT**; Clinker **1,928.96 MT**.
- An authenticated in-app RPC invocation has not yet been performed, so device display verification remains outstanding.

## Scope boundary

Only `public.get_app_flash_messages()` was changed. No report data, tables, schema, grants, RLS, other RPCs, Import Helper configuration/scheduler, portal deployment, or APK installation was changed. The previously applied upload-status ticker RPC remains separate and unchanged.

## Source of truth

Exact applied function definition is versioned at:
`supabase/migrations/20261220162224_update_app_flash_messages_to_live_dispatch_sources.sql`
