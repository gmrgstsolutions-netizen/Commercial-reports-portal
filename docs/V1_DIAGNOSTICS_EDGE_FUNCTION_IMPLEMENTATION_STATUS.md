# V1 Diagnostics Edge Function Implementation Status

**Date:** 10 December 2026  
**Branch:** feature/legacy-dispatch-weighbridge-rebuild  
**Status:** Protected source scaffold only; not deployed.

## 1. Project and repository inspection

- The Supabase project is healthy and runs PostgreSQL 17.
- The repository previously had no `supabase/config.toml`; one is now present with only two new function entries.
- The project currently has three deployed Edge Functions: `app-login`, `app-activity`, and `manage-viewers`. Their source was inspected read-only to understand the existing profile authorization pattern. None was changed or redeployed. The new repository config explicitly preserves their currently deployed `verify_jwt=false` settings while setting `verify_jwt=true` only for the two new diagnostics endpoints.
- Those existing functions have `verify_jwt=false` and perform their own token verification. The new diagnostics functions are separate and explicitly set `verify_jwt=true`.
- The frontend .env example contains only the public Supabase URL and publishable/anon key. No secret was added to the browser application.

## 2. Added source files

- `supabase/config.toml`
- `supabase/functions/_shared/diagnostics-auth.ts`
- `supabase/functions/_shared/request-contract.js`
- `supabase/functions/_shared/request-contract.test.js`
- `supabase/functions/historical-diagnostics-summary/index.ts`
- `supabase/functions/historical-diagnostics-exceptions/index.ts`

## 3. Security behavior in the scaffold

Each endpoint:
1. Accepts POST and OPTIONS only.
2. Uses `@supabase/server@1.10.0` with `auth: 'user'` and `verify_jwt=true` to validate the incoming bearer token and create a request-scoped user client.
3. Resolves the current profile through that user-scoped client and the existing self-read RLS policy; requires `role='admin'` and `is_active=true` on every request.
4. Does not accept caller-supplied identity or role fields.
5. Applies a configured origin allow-list via `DIAGNOSTICS_ALLOWED_ORIGINS`; no wildcard origin is enabled.
6. Requires JSON content type and limits the request body to 16 KiB.
7. Validates exact allow-listed dataset/family names, single-calendar-month partitions, page size 1–500, and bounded non-empty cursors.
8. Returns generic errors with request IDs and does not expose profile data, SQL, or stack traces.

No service-role API key is used by the diagnostics authorization helper. The verified request-scoped Supabase client reads only the caller's own profile row under RLS. The separate `SUPABASE_DB_URL` is used only server-side for fixed read-only SQL inside read-only transactions; neither value is exposed to the Vite client.

## 4. Deliberate partial state

The summary endpoint now returns monthly inventory and M1–M6 raw-exact overlap buckets, but explicitly sets `complete=false`; normalized candidate matches and exception counts are marked `not_run`. M7 is `unavailable` because the current private schema has no Scrap cancellation source. The separate exception-page endpoint still returns `503 DIAGNOSTICS_QUERY_NOT_READY` until stable exception identities and signed keyset cursors are implemented.

## 5. Automated validation

The feature-branch workflow now runs both:
- `src/diagnostics/reconciliationContract.test.js`
- `supabase/functions/_shared/request-contract.test.js`

The request validator tests cover valid requests, impossible and reversed dates, month-boundary ranges, unknown datasets and exception families, caller-supplied identity/role fields, active-admin role/status decisions, page limits, and invalid cursors. The combined CI run completed successfully: Build #103 (`8387008fa15f0088d18dfa6ed0247979e198f30a`) passed Deno type-checking for both Edge Functions, all Node contract tests, and the Vite portal build.

## 6. Not done / release blockers

- No Edge Function has been deployed.
- No Edge Function secret or allowed-origin value has been created or changed.
- No SQL, RPC, policy, grant, table, or index has been created or changed.
- The new summary endpoint performs only bounded read-only queries against private Cement, saved-line, Clinker, Scrap, and cancellation sources. No write path is present.
- No historical import, production data write, old portal update, or APK update has occurred.
- The monthly source queries, query-plan evidence, exception cursor signing, rate limits, timeout handling, and full authorization integration tests remain to be implemented and reviewed.

## 7. Supabase reference guidance checked

Current Supabase guidance recommends `@supabase/server` for stateless bearer-token auth in Edge Functions. The new endpoints use `withSupabase({ auth: 'user' })`, explicit `verify_jwt=true`, and a current active-profile check through the RLS-scoped user client. See:
- https://supabase.com/docs/guides/functions/auth
- https://supabase.com/docs/guides/functions/auth-headers
- https://supabase.com/docs/guides/functions/secrets
- https://supabase.com/docs/guides/auth/choosing-a-server-package


## 8. Monthly inventory query stage

The summary endpoint now has a bounded read-only inventory query implementation in the feature branch.

- Uses the platform-provided `SUPABASE_DB_URL` only inside the Edge Function and a pinned Postgres.js driver.
- Executes inventory and overlap reads in separate PostgreSQL `REPEATABLE READ, READ ONLY` transactions.
- Enforces an 8-second statement timeout and 1-second lock timeout.
- Uses fixed SQL statements with parameterized month bounds and source kind.
- Returns independent inventory rows for Cement, saved invoiced lines, saved allocations, Clinker, Scrap, and dispatch cancellations.
- Reports Scrap line/key diagnostics but always returns a null Scrap quantity total until UOM mapping is supplied.
- Returns `complete=false`; `dataset=all` includes raw-exact M1–M6 overlaps, while a single-dataset request returns inventory only. Normalized candidate analysis and exception families remain `not_run`. M7 is explicitly unavailable because there is no Scrap cancellation source in the current private schema.
- The separate exceptions endpoint remains fail-closed with `503 DIAGNOSTICS_QUERY_NOT_READY`.

The source-specific CTEs were separately validated using read-only SQL for November 2026. Query plans show the existing saved-line date index is used; Cement, Clinker, Scrap and cancellations use bounded sequential scans. No index or schema changes were made.

The feature CI now type-checks both Edge Function entrypoints and runs a Deno unit test for the inventory response mapper, in addition to the existing Node contract tests and portal build. Latest run verification is tracked separately; no function deployment or secrets configuration has been changed.


## 9. Raw-exact overlap stage

The summary endpoint now computes the six available raw-exact comparison passes M1–M6 for `dataset=all`. It reports left-only, one-to-one, multiple, right-only, and blank-reference buckets. Source-filtered requests mark cross-source passes as not run. M7 is explicitly unavailable because the current private schema has no Scrap cancellation table/source. No placeholder zero is returned for M7.

Each inventory and overlap batch uses its own PostgreSQL `REPEATABLE READ, READ ONLY` transaction, an 8-second statement timeout, and a 1-second lock timeout. The response labels the combined result as best-effort across two read-only transactions; it does not claim one shared database snapshot.

The exception endpoint still returns `503 DIAGNOSTICS_QUERY_NOT_READY`. Normalized candidate joins, signed cursors, exception rows, and exception counts are still pending.

The Deno test suite covers inventory mapping, unresolved Scrap UOM behavior, safe numeric counts, raw-exact overlap mapping, and the unavailable Scrap cancellation state. CI Build #124 passed Deno type-checking, Deno tests, Node contract tests, and the Vite build for the raw-overlap implementation.


## 10. Encrypted exception cursor foundation

The feature branch now contains `cursor-crypto.ts`:
- AES-256-GCM authenticated encryption with a fresh 96-bit nonce per cursor.
- Cursor payload is encrypted, so internal invoice/reference sort keys are not readable from the token.
- Associated authenticated data binds the token to contract version, query version, exception family, date range, and page limit.
- Cursor lifetime is 15 minutes; token length is capped at 4,096 characters and the internal key is capped at 512 characters.
- The exception endpoint validates any supplied cursor against the exact request filters and rejects tampered, expired, or mismatched cursors.
- The runtime secret name is `DIAGNOSTICS_CURSOR_ENCRYPTION_SECRET`; it has not been created or set in Supabase. No cursor can be issued or consumed in a deployed function until that secret is configured.

The exception endpoint still returns `503 DIAGNOSTICS_QUERY_NOT_READY` after request/cursor validation because the stable exception row queries have not yet been implemented. CI now runs cursor round-trip, tampering, expiry, filter-binding, secret-strength, and key-length tests. Build #150 passed the complete workflow: Edge Function type-check, Deno tests, Node contract tests, and Vite build.
