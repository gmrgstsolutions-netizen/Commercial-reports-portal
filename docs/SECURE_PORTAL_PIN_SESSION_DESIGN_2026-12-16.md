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
