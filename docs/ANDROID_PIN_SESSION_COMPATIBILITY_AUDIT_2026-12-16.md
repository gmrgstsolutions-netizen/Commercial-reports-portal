# Android Compatibility Audit for PIN Session Rollout — 16-Dec-2026

Source repository: `gmrgstsolutions-netizen/sales-dispatch-reports-android`
Reviewed branch: repository HEAD (source files read-only)
Portal integration branch: `feature/legacy-dispatch-weighbridge-rebuild`
Status: audit only. No Android source, APK, Supabase project, or production resource changed.

## Existing Android authentication/session behavior

The current Android `MainActivity.java`:
- Signs in by POSTing email/password to `/functions/v1/app-login`.
- Stores Supabase access and refresh tokens in Android `SharedPreferences`.
- Restores a saved session by refreshing the Supabase refresh token.
- Calls `get_my_app_access` after sign-in/restore.
- Starts a separate activity session by calling `app-activity` with action `start`.
- Sends an activity heartbeat every 60 seconds while the activity is foregrounded.
- Stops sending heartbeats in `onStop()`.
- Keeps an explicit Logout button and calls the activity session end flow.
- Has no four-digit PIN unlock or biometric unlock flow in the inspected source.

The Android activity session ID is generated and tracked separately from the Supabase Auth JWT. The existing `app_user_sessions` table does not bind that activity session to the JWT `session_id`, and the current activity Edge Function only checks that the supplied activity session row belongs to the authenticated user. It does not enforce the proposed PIN-unlocked application session.

## Compatibility constraints

1. Do not require the new portal's opaque PIN-session header globally on the staging project's Data API until Android has been upgraded or the portal is isolated onto its own staging project/API boundary. The current APK does not send that header.
2. Do not silently repurpose `app_user_sessions`; it is already used for Android activity monitoring and has a different session model.
3. Do not change `app-login` to require a PIN before deciding whether the Android APK is in scope. It is the Android's login route, while the React portal currently uses direct Supabase Auth sign-in.
4. Existing Android role eligibility is narrower than the portal's role set. Keep Android role rules distinct; do not copy its admin/viewer-only condition into portal authorization.
5. The user requested no ordinary-user logout control and four-digit PIN unlock. The current APK still has an explicit logout control and stores refresh tokens. Removing the button alone is not equivalent to secure PIN locking; token/session enforcement is required.
6. Android currently stops heartbeats in the background. If 15-minute idle lock is required for Android too, server-side expiry must be independent of client heartbeat behavior and app resume must require PIN re-unlock.
7. Fingerprint/biometric support is not present in the inspected source. If added, Android Keystore/BiometricPrompt should only release a locally protected credential; the server must still validate the app-session token and idle expiry.

## Recommended release boundary

**Safer near-term approach:** implement and validate the PIN session for the new React portal on staging using a dedicated portal app-session boundary. Keep the legacy Android API behavior unchanged during this phase. Do not install a global PostgREST pre-request gate on the shared project until the APK and any other API consumers are migrated or the staging project is demonstrably portal-only.

If the same staging Supabase project is used by Android, a global pre-request hook that rejects requests without the new PIN header will break the current APK's direct RPC calls. That is a release blocker, not a minor compatibility issue.

## Android work remaining if APK is included in this release

- Add a PIN creation/setup and unlock experience after initial email/password login.
- Remove the ordinary-user logout control only after a secure lock/recovery path exists.
- Bind the app session to the Auth user and JWT `session_id`.
- Store the opaque app-session token using Android Keystore-backed protection; never store the PIN itself.
- On foreground resume, require PIN if the server-side idle timeout has elapsed.
- Add optional BiometricPrompt unlock without bypassing server validation.
- Extend server activity/session validation to admin/viewer roles without weakening existing role checks.
- Test token refresh, password reset, profile deactivation, device revocation, offline resume, app update, concurrent devices and 15-minute expiry.
- Produce and test a new APK only after the backend and UI changes are integrated.

## Current decision

For the fastest safe portal release, isolate the portal's PIN enforcement from the legacy Android client first. Treat APK PIN/biometric parity as a separate workstream unless the user explicitly requires both applications to ship together. No production changes were made.
