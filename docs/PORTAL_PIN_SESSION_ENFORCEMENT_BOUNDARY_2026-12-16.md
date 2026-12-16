# Portal PIN Session Enforcement — Source Boundary Audit (16-Dec-2026)

Branch: `feature/legacy-dispatch-weighbridge-rebuild`
Scope: static source inspection only. No database, Edge Function, Auth setting, production, or operational-data changes were made.

## Critical finding: the portal does not use the legacy app-login Edge Function

The current React portal creates a browser Supabase client using `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, restores the Supabase Auth session with `supabase.auth.getSession()`, listens with `onAuthStateChange`, and calls `supabase.auth.signInWithPassword()` directly from the browser login flow.

The portal then reads `profiles` directly to resolve role and active status. It does not invoke `app-login`, `app-activity`, or any PIN/session Edge Function in the inspected main entrypoint. The existing `app-login` function is therefore not the portal's login path; it is part of the legacy Android activity/login flow and currently admits only admin/viewer roles.

The portal's role handling includes admin, uploader, dispatch_uploader, and weighbridge_uploader in the shift-incharge save path. The PIN implementation must preserve the portal's actual role set and must not simply transplant the Android admin/viewer login flow.

## Direct portal access surface found in inspected components

### Main portal entrypoint

Direct table reads/writes:
- `profiles`
- `packing_bag_types`
- `packing_bag_receipts`

Direct RPC calls:
- `delete_packing_bag_receipt`
- `get_packing_bag_ledger`
- `get_packing_bag_stock_statement`
- `get_shift_incharge`
- `get_weighbridge_latest_dates`
- `get_weighbridge_outside_report`
- `get_weighbridge_pending_report`
- `get_weighbridge_report`
- `save_packing_bag_receipts`
- `save_shift_incharge`
- `update_packing_bag_receipt`

Auth calls: `getSession`, `onAuthStateChange`, `signInWithPassword`, `signOut`.

### Connected portal components inspected

| Component | Direct table access | RPC calls |
|---|---|---|
| CombinedDispatchUpload | — | `save_combined_dispatch_import` |
| PackingPlantConnected | `pp_shifts`, `pp_running_intervals`, `pp_shift_staff`, `pp_stoppages`, `pp_stoppage_reasons` | `replace_packing_plant_shift_stoppages` |
| PackingPlantRegistersConnected | `pp_employees`, `pp_holidays`, `pp_stoppage_reasons`, `pp_attendance`, `pp_bag_counting_sessions`, `pp_packslip_timestamps`, `pp_overtime_entries` | `get_pp_dispatch_matches`, `replace_pp_attendance_range` |
| PackingPlantReportsConnected | `profiles`, `packing_plant_grade_performance_daily`, `packing_plant_historical_stoppage_reason_daily`, `pp_daily_stoppage_reasons`, `pp_stoppages` | `get_packing_plant_daily_stoppage_report`, `get_packing_plant_performance_report`, `get_packing_plant_stoppage_report` |
| WeighbridgeUpload | — | `replace_weighbridge_snapshot` |
| PackingBagUsageUpload | — | `save_packing_bag_usage_upload` |

This is a component-level source inventory, not yet the complete repository-wide manifest. Other imported components, indirect helpers, SQL triggers, SECURITY DEFINER dependencies, and Android call paths still need to be included before declaring the access boundary complete.

## Required implementation consequence

A PIN screen in React alone would not protect data. The current app performs direct PostgREST table operations and calls granted RPCs using the normal authenticated JWT. If only the UI is locked after 15 minutes, a stale JWT or a direct RPC request could continue to access protected data.

The implementation must therefore choose and consistently apply one of these boundaries:

1. A server-mediated portal data API for all protected operations, validating both the Supabase Auth session and a server-side PIN-unlocked app session on every request; or
2. A database-enforced session boundary that every protected RLS policy and every callable RPC checks, with a secure way to pass and validate the app-session credential.

The second option must not trust a client-editable metadata claim or a local-storage flag. SECURITY DEFINER functions must perform their own session check or call a tightly controlled helper, and nested function dependencies must be covered. Direct table reads must be protected by RLS policies. Upload RPCs must fail closed if the app session is locked, expired, revoked, or bound to a different Auth session.

## Session model requirements to resolve before schema migration

- Bind each app session to `auth.uid()` and the JWT `session_id` claim.
- Store only a salted, slow PIN verifier; never store plaintext PIN.
- Enforce a 15-minute idle timeout on the server using a trusted activity timestamp.
- Make successful PIN unlock refresh the server-side idle timestamp without creating a second Supabase Auth identity/session.
- Rate-limit PIN failures and provide an administrator recovery/reset flow.
- Revoke app sessions when a profile is deactivated, password reset requires it, or an administrator explicitly revokes a device.
- Define concurrency behavior for multiple tabs and multiple devices.
- Preserve the existing Android `app_user_sessions` audit semantics; do not silently repurpose that table.
- Keep existing production and legacy portal untouched.

## Verification and implementation sequence

1. Complete the repository-wide access manifest for every imported portal component, shared helper, RPC signature, Edge Function, storage operation, and Android route.
2. Map each direct table to its RLS policy and each RPC to its full nested call graph and effective role grants.
3. Design the server-validated PIN session credential and threat model.
4. Implement schema and server checks in staging only, after compatibility review.
5. Convert or protect all direct portal table and RPC access paths.
6. Add automated negative tests for locked, expired, revoked, wrong-user, wrong-JWT-session, inactive-profile, and role-mismatch cases.
7. Run authenticated admin/uploader/viewer tests and workbook acceptance tests.
8. Only then consider operational readiness; production requires separate explicit approval.

## Current decision

Do not add a client-only PIN overlay, do not change `app-login` as though it were the portal login path, and do not apply a partial migration that protects only a subset of the portal's direct RPCs. The source audit found that would create a false sense of security.
