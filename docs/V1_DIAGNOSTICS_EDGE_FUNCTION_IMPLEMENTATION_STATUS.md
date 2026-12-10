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
2. Requires the platform JWT check (`verify_jwt=true`) and independently calls Auth `getUser(token)` to verify the bearer token.
3. Resolves the current profile by the verified Auth user ID and requires `role='admin'` and `is_active=true` on every request.
4. Does not accept caller-supplied identity or role fields.
5. Applies a configured origin allow-list via `DIAGNOSTICS_ALLOWED_ORIGINS`; no wildcard origin is enabled.
6. Requires JSON content type and limits the request body to 16 KiB.
7. Validates exact allow-listed dataset/family names, single-calendar-month partitions, page size 1–500, and bounded non-empty cursors.
8. Returns generic errors with request IDs and does not expose profile data, SQL, or stack traces.

The service-role key is read only from the Edge Function environment and is not returned to the handler. It is currently used for token verification and the minimal current-profile lookup. No service key is placed in the Vite client.

## 4. Deliberate fail-closed state

After successful authentication and request validation, both endpoints return `503 DIAGNOSTICS_QUERY_NOT_READY`. No source query has been implemented. This prevents a scaffold from appearing to return complete diagnostics before the independent source queries, stable exception identities, and signed keyset cursors have been reviewed.

## 5. Automated validation

The feature-branch workflow now runs both:
- `src/diagnostics/reconciliationContract.test.js`
- `supabase/functions/_shared/request-contract.test.js`

The request validator tests cover valid requests, impossible and reversed dates, month-boundary ranges, unknown datasets and exception families, caller-supplied identity/role fields, active-admin role/status decisions, page limits, and invalid cursors. The combined CI run completed successfully: Build #103 (`8387008fa15f0088d18dfa6ed0247979e198f30a`) passed Deno type-checking for both Edge Functions, all Node contract tests, and the Vite portal build.

## 6. Not done / release blockers

- No Edge Function has been deployed.
- No Edge Function secret or allowed-origin value has been created or changed.
- No SQL, RPC, policy, grant, table, or index has been created or changed.
- No private dispatch, clinker, scrap, cancellation, or saved-line table is queried by the new functions.
- No historical import, production data write, old portal update, or APK update has occurred.
- The monthly source queries, query-plan evidence, exception cursor signing, rate limits, timeout handling, and full authorization integration tests remain to be implemented and reviewed.

## 7. Supabase reference guidance checked

The current Supabase Edge Function guidance describes platform JWT validation, bearer-token handling, and keeping secret keys in function environment variables. The new endpoints use explicit `verify_jwt=true` plus a second Auth `getUser(token)` check and a current active-profile check. See:
- https://supabase.com/docs/guides/functions/auth
- https://supabase.com/docs/guides/functions/auth-headers
- https://supabase.com/docs/guides/functions/secrets


## 8. Monthly inventory query stage

The summary endpoint now has a bounded read-only inventory query implementation in the feature branch.

- Uses the platform-provided `SUPABASE_DB_URL` only inside the Edge Function and a pinned Postgres.js driver.
- Executes all inventory reads inside an explicit PostgreSQL read-only transaction.
- Enforces an 8-second statement timeout and 1-second lock timeout.
- Uses fixed SQL statements with parameterized month bounds and source kind.
- Returns independent inventory rows for Cement, saved invoiced lines, saved allocations, Clinker, Scrap, and dispatch cancellations.
- Reports Scrap line/key diagnostics but always returns a null Scrap quantity total until UOM mapping is supplied.
- Returns `complete=false`, `completeness=inventory_only`, and explicit `not_run` statuses for all overlap and exception families. This is intentionally not a completed reconciliation.
- The separate exceptions endpoint remains fail-closed with `503 DIAGNOSTICS_QUERY_NOT_READY`.

The source-specific CTEs were separately validated using read-only SQL for November 2026. Query plans show the existing saved-line date index is used; Cement, Clinker, Scrap and cancellations use bounded sequential scans. No index or schema changes were made.

The feature CI now type-checks both Edge Function entrypoints and runs a Deno unit test for the inventory response mapper, in addition to the existing Node contract tests and portal build. Latest run verification is tracked separately; no function deployment or secrets configuration has been changed.


## 9. Raw-exact overlap stage

The summary endpoint now computes the six available raw-exact comparison passes M1–M6 for `dataset=all`. It reports left-only, one-to-one, multiple, right-only, and blank-reference buckets. Source-filtered requests mark cross-source passes as not run. M7 is explicitly unavailable because the current private schema has no Scrap cancellation table/source. No placeholder zero is returned for M7.

Each inventory and overlap batch uses its own PostgreSQL `REPEATABLE READ, READ ONLY` transaction, an 8-second statement timeout, and a 1-second lock timeout. The response labels the combined result as best-effort across two read-only transactions; it does not claim one shared database snapshot.

The exception endpoint still returns `503 DIAGNOSTICS_QUERY_NOT_READY`. Normalized candidate joins, signed cursors, exception rows, and exception counts are still pending.

The Deno test suite now covers inventory mapping, unresolved Scrap UOM behavior, safe numeric counts, raw-exact overlap mapping, and the unavailable Scrap cancellation state. CI Build #118 passed Deno type-checking, Deno tests, Node contract tests, and the Vite build for the summary endpoint implementation before the subsequent raw-overlap additions. Newer raw-overlap CI runs are being verified separately.
