# PIN Session Enforcement — Architecture Decision Record (16-Dec-2026)

Branch: `feature/legacy-dispatch-weighbridge-rebuild`
Status: proposed for staging design review; NOT implemented; no migration applied.

## Decision context

The React portal calls Supabase Auth directly and then uses the browser Supabase client for direct PostgREST table operations and RPCs. The portal has multiple roles (admin, uploader, dispatch_uploader, weighbridge_uploader, viewer/report access), and must preserve existing role-specific behavior.

A client-side inactivity timer or PIN overlay is not an authorization boundary. A valid Auth JWT can otherwise be replayed through REST/RPC outside the locked UI.

## Preferred enforcement mechanism for the portal's PostgREST surface

Supabase documents a PostgREST pre-request hook configured with:

```sql
alter role authenticator
  set pgrst.db_pre_request = 'private.assert_portal_app_session';
notify pgrst, 'reload config';
```

The pre-request function can inspect `current_setting('request.headers', true)::json`, `request.jwt.claims`, and request metadata. It runs for Data API requests, including direct table operations and RPC calls, before the endpoint executes.

Proposed flow:

1. User performs email/password Supabase Auth sign-in once.
2. Portal calls a dedicated PIN-session Edge Function with the current bearer JWT and entered PIN.
3. Edge Function validates the JWT with `auth.getUser(token)`, resolves active profile/role, validates PIN against a salted slow verifier, enforces attempt limits, and creates or unlocks a server-side app session.
4. Edge Function returns a cryptographically random opaque app-session token once. Only its hash is stored in a private table.
5. Browser stores the opaque token in session-scoped memory/sessionStorage and sends it as a custom header (for example `x-acl-app-session`) on every Supabase Data API request. It must never be put in a URL, logs, or user-editable profile metadata.
6. The PostgREST pre-request hook validates the token hash, `auth.uid()`, JWT `session_id`, session revocation state, profile active state, and the server-side idle timestamp. It updates last activity only under a carefully controlled rule and rejects expired/locked requests before any table or RPC is reached.
7. Locking/closing the app removes the browser-held token; server-side inactivity independently expires it after 15 minutes. Re-unlock requires the PIN.

The exact token format, entropy, hashing algorithm, timestamp update semantics, concurrency controls and lockout policy must be reviewed before implementation.

## Important scope limitation

Supabase documents that `pgrst.db_pre_request` applies to the Data API only. It does NOT cover Realtime, Storage, or other Supabase products. Therefore:

- Inventory and protect any Realtime subscriptions separately.
- Inventory Storage buckets and object operations separately; add appropriate Storage policies or route through a server-mediated API.
- Inventory all Edge Functions separately. Each must validate Auth JWT and app-session state itself before sensitive reads/writes.
- If any Android or other client uses the same staging project's PostgREST API, the global authenticator hook will also require that client to provide a valid app-session header. Do not enable this global hook until Android/other-client compatibility and intended scope are decided.
- A pre-request hook is a global Data API gate, not a replacement for role-based RLS policies, table grants, or per-function authorization. Preserve all current role checks.

## Portal-specific requirements

- Keep admin, uploader, dispatch_uploader, weighbridge_uploader and viewer permissions unchanged.
- Keep password sign-in once; PIN unlock must not create a second Supabase Auth user/session.
- Bind app session to both `auth.uid()` and JWT `session_id`, not merely the user ID.
- Do not trust client-supplied timestamps, profile metadata, or local flags.
- PIN verifier must be salted and slow-hashed; plaintext PIN must never be stored.
- PIN attempts need server-side throttling, escalating lockout and safe administrator reset.
- Idle lock is 15 minutes, based on server time. Client timer is UX only.
- Multiple tabs sharing the same app-session token must have deterministic activity and lock behavior.
- Device revocation, profile deactivation and password/security events must revoke the app session.
- No manual logout control for ordinary users; administrator session revocation remains available.
- Fingerprint is an optional local convenience only; server authorization still requires a valid app session.

## Session table proposal (not SQL-ready)

A private table should include at minimum:
- UUID primary key.
- user_id FK to auth.users.
- auth_session_id UUID from the JWT `session_id` claim.
- device identifier/label (non-secret, privacy-minimized).
- token_hash (unique, never raw token).
- pin_verifier reference or verifier data, algorithm/version and updated timestamp.
- created_at, last_activity_at, idle_expires_at, revoked_at.
- failed_attempt_count, locked_until, and security audit timestamps.

Separate PIN credential storage from individual device sessions if users can have multiple devices. Use strict grants: no direct client access to either table. Edge Functions use service-role access only after validating the caller's Auth JWT. Never expose the service-role key to the browser.

## Pre-request hook design constraints

- The hook must be owned by a trusted database role and use a fixed safe search_path.
- Its EXECUTE privilege and schema exposure must be minimized.
- It must fail closed for portal routes if the app-session header is missing, malformed, unknown, expired, revoked, bound to another user, or bound to another JWT session.
- It must not accidentally block necessary Auth endpoints, non-portal API consumers, health checks, or administrative maintenance paths; explicitly classify allowed routes before enabling.
- Avoid relying on `current_setting` values being present in non-PostgREST contexts.
- Do not make the pre-request function itself callable by ordinary clients as an unlock/verification bypass.
- Avoid updating the session row on every single GET without evaluating contention and read-only transaction behavior. Consider separating a validated last-activity heartbeat from the strict gate, but ensure all activity updates are authenticated and cannot extend a revoked/expired session.
- Validate compatibility with PostgREST version and read-replica routing before rollout.

## Alternative if global pre-request scope is too broad

Use a server-mediated portal API for all protected operations. The API validates both the Auth JWT and app-session token and performs all DB operations server-side. This is more invasive because current portal components directly use PostgREST and must be migrated; it may be preferable if other clients must continue using the same database without the new app-session header.

## Required tests before staging migration

1. No header: all protected REST table and RPC requests rejected.
2. Invalid/random token: rejected.
3. Valid token, wrong user: rejected.
4. Valid token, wrong JWT `session_id`: rejected.
5. Valid token, inactive profile: rejected.
6. Expired after 15 minutes: rejected even if browser timer is bypassed.
7. Revoked token: rejected immediately.
8. PIN brute-force attempts: throttled/locked server-side.
9. Correct PIN: unlocks existing Auth session without creating a new Auth session.
10. Role tests: admin, uploader, dispatch_uploader, weighbridge_uploader and viewer retain only their existing allowed operations.
11. Direct table access and every RPC are covered, including SECURITY DEFINER and nested function calls.
12. Edge Functions, Storage, Realtime and Android compatibility are independently verified.
13. Existing business rules and upload transaction atomicity remain unchanged.
14. Rollback procedure restores previous staging API behavior without touching production.

## Current implementation status

No schema, database role setting, Edge Function, Auth setting, production resource, or operational data was changed as part of this ADR. This is a design decision record only. The next safe step is to complete the cross-client/Edge/Storage/Realtime inventory and test the proposed pre-request behavior in an isolated staging branch before enabling it globally.
