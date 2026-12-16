# Secure Portal PIN and 15-Minute Session Design

Date: 16-Dec-2026
Scope: staging branch only; design/inventory, no database or production changes.

## User requirement

- One email/password sign-in, followed by a four-digit PIN to unlock a previously authenticated device.
- Automatically lock after 15 minutes without user activity.
- Do not expose a manual Sign out button in the normal user interface.
- Preserve role restrictions for admin, uploader, viewer and the dispatch/weighbridge uploader roles.
- The same access controls must apply to the web portal and any supported Android client.

## Current implementation findings

1. The Vite portal creates a normal Supabase JS client with default auth storage and token refresh. It signs in directly with `supabase.auth.signInWithPassword` in `starter/andhra-cements-portal/src/main.jsx`; there is no app-level idle timer, PIN screen, session registration, or heartbeat in this portal entry point.
2. The portal reads `profiles`, `packing_bag_types`, and `packing_bag_receipts` directly, and calls multiple SECURITY DEFINER RPCs for reports and writes. A visual lock overlay alone would not revoke the browser's still-valid access token or prevent direct API calls.
3. Existing `app-login` Edge Function is a separate legacy login flow limited to active `admin` and `viewer` profiles, and its password lockout handling is viewer-specific. The portal currently bypasses this function and calls Supabase Auth directly. It cannot simply replace the portal login because it would reject the uploader roles used by this project.
4. Existing `app-activity` Edge Function also accepts only `admin` and `viewer`. It records activity rows in `app_user_sessions` and `app_report_activity`, but it is not wired into the current portal entry point and does not enforce access expiry for the portal's report/upload RPCs.
5. Existing `private.viewer_device_sessions`, `private.assert_viewer_device_session()`, and viewer-device reset RPCs are viewer-specific. The current assertion function is effectively a no-op. They are not an all-role PIN/session implementation.
6. The current UI checks `profiles.is_active` on load, but this alone is not a session-idle enforcement mechanism. The hidden internal `signOut()` is retained for account deactivation; normal users do not see a manual sign-out control.
7. Supabase Auth documentation describes session inactivity timeout as a server-side refresh/session control, but this is not equivalent to a 15-minute application-idle PIN lock. The Auth setting is enforced when a session refreshes and does not proactively erase a browser's UI state at exactly 15 minutes. Plan availability and project configuration must be checked before relying on it.

## Required architecture before implementation

### A. One authoritative app-session record

Create an all-role private session table keyed to the Supabase Auth `session_id` claim and user ID. Store only a salted PIN verifier (never plaintext PIN), PIN failure count/lock state, device registration metadata, created/last-activity/locked/ended timestamps, and server-generated identifiers. Keep viewer-only legacy tables isolated until migration compatibility is established.

### B. Enrollment and PIN verification

- First login remains email/password through Supabase Auth for every supported active role.
- After successful login, register the current Auth `session_id` and device with a server-side Edge Function/RPC that validates the JWT using Auth `getUser` and checks the active profile.
- PIN setup/rotation must be authenticated, rate limited and stored as a salted slow hash. Never send a PIN verifier or service-role credential to the browser.
- Unlock must verify the PIN server-side, increment failed attempts atomically, apply a cooldown/lockout, and return success only for the same user + Auth session + registered device.
- A PIN unlock must not silently create a new Auth session or bypass account inactivity/deactivation.

### C. Server-enforced inactivity and lock

- Track meaningful user activity server-side. Do not trust a browser-provided timestamp as authoritative.
- After 15 minutes without accepted activity, mark the app session locked on the server.
- On lock, every protected read/write path must reject requests until successful PIN verification. This includes direct table reads protected by RLS, RPCs (including SECURITY DEFINER functions), Edge Functions, file/upload transactions and any Android access path.
- Do not use a client-only timer/localStorage flag as the security boundary. A client timer may display the lock screen, but the database/API must independently enforce the lock.
- Distinguish the 15-minute app lock from a longer Auth refresh-token/session lifetime. If the app lock cannot be enforced for every route, the feature is not ready to release.

### D. Authorization coverage inventory

Before migration, produce a complete manifest of:
- All public-schema tables/views read directly by each portal component and their RLS policies/grants.
- Every RPC called by the portal, imported subcomponents, Edge Functions and Android client.
- Every SECURITY DEFINER function and the active-role check it performs.
- Every upload/write route and its ownership, date-range and role constraints.
- Existing activity/session endpoints and any scheduled cleanup.
No broad grant/revoke or generic wrapper should be applied without this map; that could either break operational uploads or leave a bypass.

### E. Safe rollout

1. Implement and test the session primitives in staging only.
2. Add enforcement in a backward-compatible mode with explicit session registration for each supported client.
3. Migrate portal and Android clients together; reject unregistered sessions only after all supported clients are updated.
4. Test role-by-role, direct REST/RPC attempts while locked, inactivity across hidden/background tabs, browser refresh/reopen, network loss, concurrent tabs/devices, PIN retries, admin reset and account deactivation.
5. Only after authenticated acceptance and workbook workflows pass should this be considered for production approval.

## Acceptance tests (all required)

- Active admin, uploader, dispatch uploader, weighbridge uploader and viewer can authenticate according to their allowed portal roles.
- Inactive and unsupported roles are rejected server-side.
- Valid PIN unlock works only for the matching registered user/session/device.
- Incorrect PIN increments a server-side counter; repeated attempts trigger lockout/cooldown.
- At 15 minutes idle, the UI locks and direct RPC/table/Edge Function calls fail even if the JWT is still unexpired.
- Successful PIN unlock restores access without repeating email/password.
- Expired/revoked Auth sessions cannot be unlocked with PIN.
- Account deactivation and admin session revocation take effect on protected operations.
- Concurrent tabs cannot keep an idle session alive by background refresh alone.
- Normal portal users have no visible manual Sign out control.
- All legacy Android flows are either migrated and tested or explicitly excluded from release.

## Current status

Design/inventory only. No PIN/session schema, RLS policy, Auth setting, Edge Function, or production configuration was changed as part of this review. The staging portal must not be declared operationally ready until this implementation and its acceptance tests are complete.

## Direct data paths confirmed in staging source and RLS review

The following direct table access paths were found in portal components and must be included in the session-guard rollout. They are not all routed through SECURITY DEFINER RPCs.

- Main portal: direct reads of `profiles`, `packing_bag_types`, and `packing_bag_receipts`; packing bag ledger/statement reads use RPCs.
- Packing Plant shift entry: direct reads/writes on `pp_shifts`, `pp_running_intervals`, `pp_shift_staff`, and `pp_stoppages`; stoppage replacement also uses `replace_packing_plant_shift_stoppages`.
- Packing Plant registers: direct reads/writes on `pp_employees`, `pp_holidays`, `pp_attendance`, `pp_bag_counting_sessions`, `pp_packslip_timestamps`, and `pp_overtime_entries`; it also calls `replace_pp_attendance_range`.
- Packing Plant report screens: direct historical/performance edits and reads touch `packing_plant_grade_performance_daily`, `packing_plant_historical_stoppage_reason_daily`, `pp_daily_stoppage_reasons`, and `pp_stoppages`; report summaries also use RPCs.
- Dispatch, clinker, combined dispatch, packing bag usage and weighbridge snapshot uploads use dedicated RPCs rather than direct table writes in their upload components.

Selected staging RLS policies were inspected:
- Attendance: active users can read; active admin/uploader can insert rows they create; only admin can update/delete. This preserves the approved uploader-first-submission/admin-edit rule.
- Employees and holidays: active users can read; admin manages.
- Overtime: active users can read; active admin/uploader can insert; admin alone can edit/delete.
- Shift/run/staff records: active users can read; active admin/uploader can manage.
- Stoppages: active users can read; admin/uploader can insert; admin alone can update/delete.
- Packing bag receipts/types: active users can read; writes use admin-only RPCs.
- Historical packing performance and historical reason rows: active users can read; admin manages.

These policies currently use active-user checks but do not bind authorization to a PIN-unlocked app session. Session enforcement must be added without changing the role and attendance behaviors above. This inventory is a source scan plus selected RLS policy review, not yet a complete exhaustive manifest of every imported component, view, RPC, and Android route.


## Expanded source inventory pass (16-Dec-2026)

The following first-party portal modules were fetched from the staging branch commit above and scanned for literal Supabase `.from()` and `.rpc()` calls:

- `src/main.jsx`
- `src/PackingPlantConnected.jsx`
- `src/PackingPlantRegistersConnected.jsx`
- `src/PackingPlantReportsConnected.jsx`
- `src/CombinedDispatchUpload.jsx`
- `src/PackingBagUsageUpload.jsx`
- `src/CommercialReportLayout.jsx`
- `src/ScrapSalesUpload.jsx`
- `src/CancelledInvoicesUpload.jsx`
- `src/WeighbridgeUpload.jsx`
- `src/HistoricalDiagnostics.jsx`

### Literal direct-table access by module

- `main.jsx`: `profiles`, `packing_bag_types`, `packing_bag_receipts`.
- `PackingPlantConnected.jsx`: `pp_shifts`, `pp_running_intervals`, `pp_shift_staff`, `pp_stoppage_reasons`, `pp_stoppages`.
- `PackingPlantRegistersConnected.jsx`: `pp_employees`, `pp_holidays`, `pp_stoppage_reasons`, `pp_attendance`, `pp_bag_counting_sessions`, `pp_packslip_timestamps`, `pp_overtime_entries`.
- `PackingPlantReportsConnected.jsx`: `profiles`, `packing_plant_grade_performance_daily`, `packing_plant_historical_stoppage_reason_daily`, `pp_daily_stoppage_reasons`, `pp_stoppages`.
- The other listed upload/layout/diagnostic modules had no literal `.from()` calls in this scan; that does not rule out indirect access through callbacks, imported helpers, or dynamically named tables.

### Literal RPC calls by module

- `main.jsx`: `get_packing_bag_ledger`, `get_packing_bag_stock_statement`, `get_shift_incharge`, `get_weighbridge_latest_dates`, `get_weighbridge_outside_report`, `get_weighbridge_pending_report`, `get_weighbridge_report`, `save_shift_incharge`, `save_packing_bag_receipts`, `update_packing_bag_receipt`, `delete_packing_bag_receipt`.
- `PackingPlantConnected.jsx`: `replace_packing_plant_shift_stoppages`.
- `PackingPlantRegistersConnected.jsx`: `get_pp_dispatch_matches`, `replace_pp_attendance_range`.
- `PackingPlantReportsConnected.jsx`: `get_packing_plant_daily_stoppage_report`, `get_packing_plant_performance_report`, `get_packing_plant_stoppage_report`.
- `CombinedDispatchUpload.jsx`: `save_combined_dispatch_import`.
- `PackingBagUsageUpload.jsx`: `save_packing_bag_usage_upload`.
- `WeighbridgeUpload.jsx`: `replace_weighbridge_snapshot`.

The main portal also selects report RPC names dynamically from report configuration arrays and invokes them through `supabase.rpc(selected.rpc, args)` or `supabase.rpc(rpcName, rpcArgs)`. Therefore, the literal-call list above is not the complete RPC allowlist. The dispatch, weighbridge and scrap report configuration arrays, plus all dynamic report branches, still need to be enumerated against the deployed staging function catalog.

### Remaining inventory gaps

- This pass did not establish a complete recursive source-tree listing; imported modules and transitive helpers outside the listed files may add access paths.
- The Android source/repository route has not yet been identified and mapped. The web portal's inventory cannot be treated as coverage of Android.
- Views, SQL functions called indirectly by views/triggers, Storage buckets/policies, Edge Function callers, scheduled jobs, Realtime subscriptions and direct REST calls have not yet been exhaustively inventoried.
- The direct-table and RPC findings are an access-path map for the next pass, not proof that all protected operations are PIN-session guarded.


## Existing Android APK repository review (16-Dec-2026)

The existing Android repository was located: `gmrgstsolutions-netizen/sales-dispatch-reports-android`, default branch `main`. Its primary activity is `app/src/main/java/com/bhushan/salesdispatch/MainActivity.java`.

Observed Android behavior from the current source:

- Email/password login is sent to the `app-login` Edge Function; the returned access and refresh tokens are persisted in Android `SharedPreferences`.
- On app restore, the client refreshes the saved refresh token and calls `get_my_app_access`.
- The activity starts `app-activity` monitoring and sends a heartbeat every 60 seconds while foregrounded. `onStop()` stops the heartbeat.
- The app exposes a manual Logout button and clears the saved tokens when logout is invoked. This differs from the requested no-manual-logout user experience.
- The `app-activity` Edge Function checks only active `admin` and `viewer` profiles. It records `start`, `heartbeat`, `end` and report-open events in `app_user_sessions` / `app_report_activity`. Its heartbeat path updates `last_seen_at`; it does not lock the session after 15 minutes or guard the Android app's report RPCs.
- Android calls a separate app access/report RPC set, including `get_my_app_access`, dispatch/clinker/transporter/under-loading/monthly/state/trade/invoice reports, scrap reports, weighbridge reports, `get_shift_incharge`, and admin permission/activity functions. The Android list is not identical to the current web portal's set.
- The Android login/activity implementation is therefore a legacy, separate authorization path, not a client already covered by the new all-role PIN design. Its role restrictions and session model must be reconciled before claiming Android parity.

### Android security compatibility blocker

The current Android activity heartbeat is an audit/online-presence signal only. It must not be treated as proof of a secure 15-minute idle lock. Its report calls continue to use the Supabase access token directly, and the activity endpoint does not gate those calls. In addition, its login/activity Edge Functions currently reject uploader roles. The Android client and server routes require a coordinated migration or an explicit release decision to exclude that APK from the new portal's supported-client scope.

No Android source, Android APK, Supabase function, database schema or production setting was modified in this review.


## Staging database catalog and security review (16-Dec-2026)

Read-only catalog inspection was performed against staging project `tcyhmoazqycmvuuvkolh`. No database objects, grants, policies, functions, or Auth settings were changed.

### RLS-disabled private tables: advisor finding and grant verification

Supabase Security Advisor reports these nine `private` tables as RLS-disabled (critical):

- `private.app_flash_messages`
- `private.app_flash_settings`
- `private.cancelled_dispatch_invoices`
- `private.cement_dispatch_details`
- `private.packing_bag_stock_baselines`
- `private.report_import_lines`
- `private.report_saved_lines`
- `private.scrap_sales`
- `private.shift_incharge_signoffs`

Important qualification from a separate PostgreSQL privilege check: the `private` schema has no USAGE grant to `anon`, and no table-level SELECT/INSERT/UPDATE/DELETE privileges were found for `anon`, `authenticated`, or `service_role` on these nine tables (or the other sampled private tables). `authenticated` does have schema USAGE on `private`, but no direct table privileges. Thus the advisor's broad "fully exposed through anon/authenticated" wording is not corroborated by the current direct schema/table grants inspected. This is not a reason to ignore the RLS finding: RLS should remain enabled as defense in depth, and effective access through owner/definer functions must be audited separately. Do not run the advisor's blanket enable-RLS SQL without policy/owner/function dependency review; no remediation was applied.

### Function and view inventory

- Catalog contains 74 functions in `public`; 72 are SECURITY DEFINER. 70 SECURITY DEFINER functions are executable by `authenticated`. None of the sampled public/private SECURITY DEFINER functions are executable by `anon`.
- Catalog contains 21 functions in `private`; 19 are SECURITY DEFINER. Eight private SECURITY DEFINER functions are executable by `authenticated`.
- No views were returned from `pg_views` for `public`, `private`, or `storage`.
- Storage currently has no buckets and no Storage policies were returned.
- There are existing database triggers for Packing Plant cleaning synchronization, stoppage overlap checks, and interval overlap checks. These trigger functions and any invoked definer routines must be treated as part of the protected write path.

The large SECURITY DEFINER inventory is not automatically a defect: many RPCs are deliberately privileged to read/write private-schema operational data. It is a high-priority audit requirement. Each callable function must be classified as read, write, admin-only, uploader, or general active-user; inspect its full body for `auth.uid()`, active-profile/role checks, date bounds, input validation, and private-schema exposure. Do not bulk revoke or convert to SECURITY INVOKER: that would break legitimate portal reports and transactional uploads until replacement grants/policies are proven.

### Edge Function configuration and authentication

Staging has three active Edge Functions: `app-login`, `app-activity`, and `manage-viewers`. All three currently have platform `verify_jwt=false`, so their own code must authenticate requests.

- `app-login` intentionally accepts email/password and calls Supabase Auth `signInWithPassword`; it checks an active profile but currently permits only `admin` and `viewer`, not `uploader`. Viewer-only failed-password lockout is implemented in this function; this path is legacy and not the web portal's current direct Auth login.
- `app-activity` manually validates the bearer token with `admin.auth.getUser(token)` and checks active profile, but permits only `admin` and `viewer`. It records heartbeats and report activity; it does not enforce idle lock and does not guard all report RPCs. Its service-role database access makes its explicit identity/role checks security-critical.
- `manage-viewers` manually validates the bearer token with `getUser(token)` and checks active admin profile before viewer-management operations. Its actions and role restrictions require review before reusing for all-role PIN/session administration.

The PIN/session rollout must either set platform JWT verification appropriately or preserve deliberate unauthenticated login behavior while requiring explicit token verification on every other endpoint. It must extend role handling to the current `admin`, `viewer`, and `uploader` model without weakening administrator checks.

### Remaining verification

- Inspect all 70 authenticated-callable public SECURITY DEFINER function bodies, plus eight authenticated-callable private SECURITY DEFINER routines, against the actual role matrix and PIN-session enforcement plan.
- Inspect grants on functions by exact signature, including inherited PUBLIC privileges, and identify functions exposed by PostgREST.
- Inspect table ownership, default privileges, sequences, composite types, and any SECURITY DEFINER call graph.
- Confirm all API-exposed schemas and Data API configuration; direct SQL grants checked here do not alone prove API exposure settings.
- Inspect Android report RPCs against the same function catalog and confirm uploader/admin/viewer authorization parity.
- Test each path with authenticated browser sessions; catalog inspection is not a substitute for runtime negative tests.

No staging or production schema, function, grant, RLS policy, Edge Function, or Auth configuration was modified by this review.


### Initial SECURITY DEFINER body-pattern review

A first body scan of all 70 authenticated-callable public SECURITY DEFINER functions found:

- 12 directly call `private.assert_viewer_date_access(...)`.
- 6 call `private.apply_viewer_date_range(...)`.
- The remaining functions use other patterns (direct active-profile/role checks, `private.is_active_user()`, `private.can_upload()`, `private.can_manage_packing_bags()`, admin-only helper checks, or workflow-specific ownership checks). The counts above are pattern matches, not a pass/fail security verdict; they are not mutually exclusive.
- `private.is_active_user()` currently checks only `profiles.id = auth.uid()` and `profiles.is_active`. It does not check a PIN-unlocked application session.
- `private.is_admin()` checks active profile and role=admin, but not PIN-session state.
- `private.can_upload()` checks active profile and role in admin/dispatch_uploader/uploader, but not PIN-session state.
- `private.can_manage_packing_bags()` checks active admin profile, but not PIN-session state.
- Critically, `private.assert_viewer_device_session()` is explicitly a no-op in staging (its body returns immediately). `private.assert_viewer_date_access()` calls it only when the current role is viewer. This confirms that the legacy viewer device/session binding is disabled and is not a basis for the requested all-role 15-minute lock.

The current role/date/ownership checks are useful controls and must be preserved. The PIN/session design must add a server-side unlocked-session predicate without replacing those checks, and must cover all 70 authenticated-callable SECURITY DEFINER functions, including those that do not call the existing date/session helpers. Any central helper change must be paired with an explicit function-entrypoint audit because many functions perform their own profile checks rather than calling `private.is_active_user()`.

Examples confirmed in function bodies:
- Dispatch and clinker import RPCs check active profiles and uploader/admin roles, validate payloads, and enforce the uploader date window.
- Cancelled invoice and scrap uploads are admin-only through `private.is_admin()`.
- Packing-bag receipt maintenance is admin-only through `private.can_manage_packing_bags()`; bag usage/opening balance paths use admin guards.
- Attendance replacement is explicitly admin-only; Packing Plant stoppage replacement checks active admin/uploader roles.
- Report-line staging/commit uses `private.can_upload()`, per-import owner binding, and uploader date bounds.

This is a partial body review and does not yet certify every function's complete authorization logic, parameter validation, or date restrictions.


### Follow-up SECURITY DEFINER privilege and search_path checks (16-Dec-2026)

A further read-only catalog pass was completed after the initial body-pattern scan:

- Public schema contains 72 SECURITY DEFINER functions; 70 are executable by `authenticated`, and zero are executable by `anon` according to PostgreSQL's effective `has_function_privilege` check.
- All 70 authenticated-callable public SECURITY DEFINER functions in this pass contained an `auth.uid()` reference or one of the recognised role/session/date/ownership guard helpers/patterns. A filtered query for callable functions with none of those markers returned no rows. This is a useful screening result, not proof that every branch is correctly authorized: the complete bodies, nested helper calls, and function-specific role matrix still need review.
- No public SECURITY DEFINER function lacked a `search_path` function setting in this catalog snapshot. Sixty-seven have a configured path that includes one or more of `public`, `private`, or another non-system schema. Schema privilege checks showed that neither `anon` nor `authenticated` has CREATE on `public`, `private`, or `extensions`; `private` also has no USAGE for `anon`. Therefore the presence of these schemas in the configured path is not, by itself, evidence of an exploitable object-shadowing path. Still review unqualified object references, schema ownership, migration/owner privileges, and nested calls before changing any function configuration.
- The schema privilege check showed `public` and `extensions` USAGE for both API roles; `private` USAGE for authenticated only; and no CREATE for anon/authenticated on those schemas.
- Latest Supabase Security Advisor snapshot: 22 RLS-enabled tables without policies (INFO), 70 authenticated-callable SECURITY DEFINER functions (WARN), and leaked-password protection disabled (WARN). The advisor output also included the known private RLS-disabled table finding set from the earlier inspection. These findings need table-by-table and function-by-function treatment; they are not instructions to apply blanket changes.

### Latest staging preview verification (16-Dec-2026)

- Deployment `dpl_33GdaZ2HKVzUXC5PuXqxK9R5w1nS` for commit `4995bd90f070da3a17d0f718e6f039ddca18df03` reached Vercel state `READY`.
- GitHub workflow run `49691507382` for that commit completed with conclusion `success`.
- Preview URL: https://commercial-reports-andhra-cements-staging-dhf3rmvzs.vercel.app
- This was a documentation-only commit/deployment. It does not mean PIN/session enforcement is implemented or that authenticated operational workflows have passed acceptance testing.

No schema, function, grant, policy, Edge Function, Auth setting, or operational data was modified during this follow-up review.


### Follow-up private-schema and table-policy inventory (16-Dec-2026)

A further read-only catalog pass examined every ordinary/partitioned table in `public` and `private` that either has RLS disabled or has no policy:

- The nine previously identified private tables remain RLS-disabled: `app_flash_messages`, `app_flash_settings`, `cancelled_dispatch_invoices`, `cement_dispatch_details`, `packing_bag_stock_baselines`, `report_import_lines`, `report_saved_lines`, `scrap_sales`, and `shift_incharge_signoffs`.
- In addition, the inventory query surfaced `private.cement_dispatch_source_files`, `private.cement_dispatch_source_rows`, `private.clinker_dispatch_invoices`, `private.clinker_dispatch_source_files`, `private.clinker_dispatch_source_rows`, `private.dispatch_trade_source_files`, `private.dispatch_trade_source_rows`, `private.dispatch_under_loading_current`, `private.dispatch_under_loading_source_files`, `private.dispatch_under_loading_source_rows`, `private.packing_plant_quantity_reconciliation_audit`, `private.viewer_app_permissions`, `private.viewer_device_sessions`, `private.viewer_report_permissions`, `private.weighbridge_completed`, `private.weighbridge_outside_gate`, `private.weighbridge_under_loading`, and `private.weighbridge_upload_log` as RLS-enabled but with no policy rows reported by the query. These are private-schema tables and the API-role direct table privileges inspected remain absent; do not infer direct REST exposure from the absence of policies alone.
- Three public tables appeared in the RLS-enabled/no-policy subset: `public.app_login_security`, `public.app_report_activity`, and `public.app_user_sessions`. Effective table privilege results showed `service_role`/administrative roles, not `anon` or `authenticated`, among roles with table privileges for these tables. Their intended access is via trusted server-side paths; confirm all Edge Function service-role usage and avoid granting client table access.
- The nine RLS-disabled private tables are owned by `postgres`. The role-privilege scan found no direct SELECT/INSERT/UPDATE/DELETE table privileges for `anon` or `authenticated`; the roles with any privileges were administrative/maintenance roles. This supports the earlier qualification but does not replace checking SECURITY DEFINER owners and nested calls.
- The private helper functions reviewed include active-profile/date-bound checks. `private.assert_viewer_device_session()` remains an explicit no-op. `private.is_active_user()`, `private.is_admin()`, `private.can_upload()`, and `private.can_manage_packing_bags()` remain role/profile helpers only; none enforces PIN-unlocked session state. These helpers are therefore not sufficient by themselves for the requested idle lock.
- Several private trigger/maintenance functions are not executable by API roles and are invoked by triggers or other routines. They must remain in the dependency graph when changing function grants or `search_path`.

No RLS, policy, grant, schema, function, Edge Function, Auth setting, or data changes were made. The next safe implementation step is to specify a complete session enforcement boundary and test harness first, then add the session primitives in staging without changing production.


### Existing internal-table grant migration and session-table suitability check (16-Dec-2026)

The repository contains `supabase/migrations/20261216100000_revoke_direct_dml_from_internal_tables.sql`; staging migration history confirms it was applied as version `20261216003829` (`revoke_direct_dml_from_internal_tables`). A post-migration privilege query verified for `public.app_login_security`, `public.app_report_activity`, `public.app_user_sessions`, and `public.pp_auto_packer_cleaning_adjustments` that:
- `anon` has no direct SELECT/INSERT/UPDATE/DELETE privilege;
- `authenticated` has no direct SELECT/INSERT/UPDATE/DELETE privilege;
- `service_role` retains the expected direct privileges;
- RLS remains enabled on all four tables.

This is an already-applied staging-only hardening migration, not a new change in this review. The associated rows were not modified. Keep these internal tables behind guarded RPC/Edge Function paths.

The existing `public.app_user_sessions` table is an Android activity/audit table with columns `id`, `user_id`, `device_label`, `app_version`, `login_at`, `last_seen_at`, `logout_at`, `is_active`, and `created_at`. It has no explicit Supabase JWT `session_id` binding, no PIN verifier/state, no locked-at or unlock-at field, and no server-enforced 15-minute state. `public.app_login_security` stores password-login failed-attempt/lock fields, not PIN verification state. These tables should not be assumed to implement the requested PIN feature; a new session model or a carefully versioned extension is required after compatibility analysis. The old Android activity semantics must not be silently repurposed.

No new SQL migration was applied during this follow-up. Production remains untouched.


### Exact callable-function privilege and hardened-path review (16-Dec-2026)

A read-only catalog query enumerated every function in `public` and `private`, including identity arguments, SECURITY DEFINER status, configured search_path, owner, and effective EXECUTE privilege for `anon`, `authenticated`, and `service_role`.

- No function in either schema was executable by `anon` in this snapshot.
- Authenticated users can execute the expected public RPC surface and a small number of private helper routines; trigger/maintenance routines are not directly executable by API roles.
- The catalog includes both SECURITY DEFINER and SECURITY INVOKER entrypoints. The latter must also be included in the session boundary because an authenticated client can call them directly when granted EXECUTE.
- The role matrix is not uniform: some import RPCs are callable by `authenticated` but not `service_role` under the effective privilege check, while trusted-server-only login-security routines are executable only by `service_role`. Do not normalize these grants without tracing the actual caller.

The review specifically inspected the functions configured with an empty search_path:
- `private.packing_bag_usage_daily(date,date)`
- `public.get_packing_bag_ledger(date,date)`
- `public.get_packing_bag_stock_statement(date)`
- `public.get_weighbridge_latest_dates(date)`
- `public.get_weighbridge_outside_report(date)`
- `public.get_weighbridge_pending_report(date)`

Their inspected SQL bodies use schema-qualified application objects; built-in PostgreSQL functions/types resolve through the implicit system catalog path. An empty path is a deliberate hardening pattern here, not an unset path. Keep it intact unless a complete dependency review proves a change necessary.

The weighbridge date-gate chain was checked at source level:
- `get_weighbridge_latest_dates` invokes `private.assert_viewer_date_access(p_date)` before returning date metadata.
- `get_weighbridge_pending_report` explicitly checks active admin/uploader/viewer role and invokes viewer date access for viewer accounts.
- `get_weighbridge_outside_report` gates its report data through `get_weighbridge_report(p_date)`; this is a transitive dependency and must be included in the runtime negative-test matrix rather than assumed safe from this source scan alone.

Important limitation: this is a catalog privilege and targeted function-body review, not a complete authorization certification. Runtime tests using real authenticated role tokens are still required for each direct table, RPC, Edge Function, and upload path. In particular, none of the inspected helper/entrypoint patterns adds the requested PIN-unlocked session requirement.

No schema, grants, policies, functions, Edge Functions, Auth settings, or operational data were changed in this review. This update is documentation-only and staging-branch-only.


### Function EXECUTE privilege matrix by schema and function type (16-Dec-2026)

A compact repeat of the staging catalog privilege query grouped every routine in `public` and `private` by SECURITY DEFINER flag and effective EXECUTE rights:

| Schema | SECURITY DEFINER | anon | authenticated | service_role | Count |
|---|---:|---:|---:|---:|---:|
| private | No | No | No | No | 2 |
| private | Yes | No | No | No | 11 |
| private | Yes | No | Yes | No | 8 |
| public | No | No | Yes | Yes | 2 |
| public | Yes | No | No | Yes | 2 |
| public | Yes | No | Yes | No | 2 |
| public | Yes | No | Yes | Yes | 68 |

This snapshot contains 74 public routines (72 SECURITY DEFINER) and 21 private routines (19 SECURITY DEFINER). No routine in either schema is executable by `anon` under the effective privilege check. In public, 70 SECURITY DEFINER routines are executable by authenticated users; 68 are also executable by service_role, while two are authenticated-only and two are service_role-only. In private, eight SECURITY DEFINER helpers are executable by authenticated users; the other private routines in this snapshot are not directly executable by the API roles.

This confirms that an authorization/session rollout must preserve the actual caller matrix rather than grant/revoke by schema or function type. In particular:
- Do not assume service_role can call every authenticated-facing RPC.
- Do not grant private helper routines to clients as a shortcut; current private schema/table exposure boundaries remain intentional.
- Include the two public SECURITY INVOKER routines in the access-path manifest; SECURITY INVOKER does not make a granted RPC exempt from app-session checks.
- Re-run this matrix after each staging migration and compare exact function signatures, not only function names.

The query is a point-in-time staging catalog snapshot. It does not establish whether each routine's full body, nested calls, triggers or caller-specific data scope are correct, and it does not replace authenticated negative tests. No database changes were made.
