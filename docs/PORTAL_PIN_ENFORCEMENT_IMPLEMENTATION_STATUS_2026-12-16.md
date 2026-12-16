# Portal PIN Enforcement Implementation Status — 16-Dec-2026

Scope: `feature/legacy-dispatch-weighbridge-rebuild` and Supabase staging project `tcyhmoazqycmvuuvkolh` only.

## Implemented in staging

- Added `public.portal_pin_credentials` and `public.portal_app_sessions`.
- RLS is enabled on both tables; direct anon/authenticated table privileges are revoked; service_role retains server-side access.
- PIN verifier uses PBKDF2-HMAC-SHA256 with per-user random salt and 310,000 iterations.
- Four-digit PIN setup is one-time; unlock verifies the stored hash.
- Five failed attempts trigger a 15-minute lockout. The counter is updated atomically through a service_role-only RPC.
- Opaque random app-session token is stored only as SHA-256 hash in the database.
- App session is bound to both the Auth user ID and JWT `session_id`.
- Data API request guard checks the custom `x-acl-app-session` header, token hash, active profile/role, 15-minute idle window, expiry and existence of the corresponding live `auth.sessions` row.
- Service-role requests are allowed through the pre-request guard for trusted server-side Edge Function work.
- Staging authenticator role now has `pgrst.db_pre_request=public.enforce_portal_pin_session`; PostgREST config reload was notified.
- Deployed Edge Function `portal-pin-session` is ACTIVE with JWT verification enabled. It supports status, setup, unlock, heartbeat, admin PIN reset and current-session revocation.
- Portal client sends the opaque session header only to `/rest/v1/` Data API requests.
- Portal UI now routes authenticated users through PIN setup/unlock before loading profile or report data, includes a 15-minute inactivity lock, and preserves shift-incharge saving after unlock.
- The portal forces the initial password change when `profiles.must_change_password=true`.
- Vercel preview environment variables for this feature branch were verified to point to staging project `tcyhmoazqycmvuuvkolh`, with `VITE_PORTAL_PREVIEW_READ_ONLY=false` as previously approved.

## Verification performed

- SQL guard simulation passed for valid token hash matching, missing-header rejection and trusted service-role bypass before enabling the hook.
- After binding the guard to `auth.sessions`, simulation confirmed a fabricated/nonexistent Auth session is rejected.
- Verified both security tables have RLS enabled, authenticated direct DML is false, and service_role DML is true.
- Verified the authenticator role setting contains `pgrst.db_pre_request=public.enforce_portal_pin_session`.
- Confirmed the Android repository still targets production Supabase; no Android or production resources changed.
- The previous portal build/CI completed successfully before the final forced-password-change and profile-error handling refinements. The newest build must be rechecked before declaring this release ready.

## Remaining before operational test

1. Confirm the newest Vercel deployment and GitHub build are READY/successful.
2. Test real sign-in for `commercial@andhracements.in`: initial password change, first PIN setup, unlock and role-gated uploader screen.
3. Test admin and viewer accounts, wrong-PIN lockout, 15-minute idle expiry, Auth logout/revocation and expired-session rejection.
4. Audit every Edge Function that serves protected portal data; the current PIN Edge Function is the portal's only direct `functions.invoke` path found in the inspected portal components. Android legacy functions remain separate and must not be modified as part of portal staging.
5. Validate all upload/report workflows and business rules using actual operational workbooks before opening the portal for operations.

## Safety boundary

No production database, Auth configuration, Edge Function, Vercel production environment, old portal or Android APK was changed. The staging pre-request gate is enabled only on the isolated staging Supabase project.


## Additional first-login hardening — 16-Dec-2026

- Confirmed that the portal's existing `complete_initial_password_change()` RPC already existed and returns JSONB; preserved its return contract.
- Added `profiles.password_change_required_at` and a trigger to timestamp each newly-required initial password change.
- The completion RPC now verifies that the Auth user's `updated_at` is later than the required-change timestamp before clearing `must_change_password`. This prevents calling the RPC directly to skip changing the password.
- The staging pre-request gate blocks all protected data access while the first-login password change is pending. It permits only the caller's RLS-filtered `GET /profiles` read and the completion RPC.
- Verified the active profile's SELECT policy is limited to self or admin.
- Staging SQL simulation passed: own-profile read allowed, protected report-table request rejected, completion RPC path allowed, and direct completion without a new Auth user update rejected.
- The final Vercel preview for commit `b9f83679f46a3a4fc715c1afb8117844f2eb0845` is READY. GitHub build workflow 538 completed successfully, including diagnostics type-check, inventory mapper test, response-contract validation and portal build.
- The subsequent password-update timestamp migration was applied to staging only. The latest Vercel build is also being prepared from commit `e42ba9c5123a013d86f755b5ed00bb1e9cc07bbf`; it includes no client UI change beyond the already READY build.

## Remaining operational gate

A real browser sign-in with the user's credentials is still required to verify the Auth password update timestamp behavior end-to-end. The user-facing password-change flow has not been exercised with real credentials; do not call the portal operationally ready until that and the workbook acceptance tests pass.
