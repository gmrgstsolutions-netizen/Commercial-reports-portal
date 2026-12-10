# V1 Diagnostics Authorization Review

**Date:** 10 December 2026  
**Branch:** feature/legacy-dispatch-weighbridge-rebuild  
**Status:** Authorization review plus protected, non-deployed Edge Function source scaffold; no live Supabase function or object changed.

## 1. Existing portal authentication pattern inspected

The current replacement portal entry point is `starter/andhra-cements-portal/src/main.jsx`.

Observed behavior:
- Supabase client is created from `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- Session is restored with `supabase.auth.getSession()` and kept current with `onAuthStateChange`.
- The signed-in user's profile is loaded from `profiles` by matching `id` to `session.user.id`.
- The selected profile fields include `id,email,full_name,role,is_active,must_change_password`.
- Inactive profiles are signed out.
- The UI defines administrator access as `profile?.role === "admin"`.
- The Historical Diagnostics navigation entry and render branch are both guarded by `isAdmin`.

This matches the portal's existing UI convention and should be preserved for the replacement portal.

## 2. Security conclusion

The existing profile lookup and `isAdmin` condition are client-side controls. They do not constitute a backend authorization boundary. A user can bypass navigation visibility and call any exposed endpoint directly.

Therefore:
- Do not connect Historical Diagnostics to direct browser queries against `private.*`.
- Do not put a service-role key or other privileged secret in Vite/browser environment variables.
- Do not treat a caller-supplied role, email, user ID, or user_metadata claim as proof of administrator access.
- The future endpoint must validate the Supabase access token and resolve the current profile/active status/role server-side on every request.
- The endpoint must return only the allow-listed diagnostics contract fields.

## 3. Implemented source boundary (not deployed)

Before implementation, select one server-side boundary and review it explicitly:

**Implemented source boundary: dedicated Supabase Edge Functions**
- Require a valid Supabase bearer access token.
- Use `@supabase/server@1.10.0` with `withSupabase({ auth: 'user' })` and `verify_jwt=true` to verify the bearer token and create a request-scoped user client.
- Read the matching `profiles` row through that user-scoped client under the existing self-read RLS policy; do not trust request-body identity fields.
- Require `is_active = true` and `role = 'admin'` for both summary and exception endpoints.
- Use `SUPABASE_DB_URL` only inside the Edge Function for fixed SQL in `REPEATABLE READ, READ ONLY` transactions; never expose the connection string to the browser.
- Execute only fixed, bounded, read-only query operations. Do not accept arbitrary SQL, table names, column names, or caller-supplied predicates.
- Enforce date-window and page-size caps on the server.
- Return the versioned `v1.reconciliation.1` response with decimal totals serialized as strings.
- Minimize fields and omit actor IDs, raw payloads, and unrelated profile/customer data.
- Apply rate/timeout controls and log a non-sensitive audit event for access and failures.

The feature branch contains the two endpoint entrypoints, a shared active-admin guard, strict request validation, and a server-only Postgres read path. The summary endpoint runs monthly inventory and M1–M6 raw-exact overlap queries in bounded read-only transactions; it marks the result incomplete while normalized comparisons and exception pages remain pending. M7 is explicitly unavailable because no Scrap cancellation source exists in the current private schema. The exceptions endpoint remains fail-closed. These files are not deployed, and the `DIAGNOSTICS_ALLOWED_ORIGINS` setting still needs configuration before browser invocation.

## 4. Alternative: narrowly scoped read-only RPC

A database RPC is acceptable only if its privilege boundary can be demonstrated:
- Authenticated caller identity is derived from `auth.uid()`.
- Active administrator status is checked inside the function using trusted profile data.
- The function uses a fixed `search_path` if SECURITY DEFINER is required and fully qualifies referenced objects.
- EXECUTE is revoked from PUBLIC/anon as appropriate and granted only to the intended authenticated role.
- It performs bounded, fixed read-only queries and returns only the allow-listed contract.
- No private table grants are added to browser roles.
- Query plans and timeout behavior are reviewed before use.

Do not create or apply this RPC under the current work item.

## 5. Authorization acceptance matrix

| Caller state | Expected summary | Expected exception page |
|---|---|---|
| Unauthenticated / missing token | Reject | Reject |
| Invalid or expired token | Reject | Reject |
| Authenticated, no profile | Reject | Reject |
| Inactive profile | Reject | Reject |
| Active uploader | Reject | Reject |
| Active viewer / non-admin | Reject | Reject |
| Active admin | Allow bounded read-only response | Allow bounded admin-only page |
| Admin role removed after login | Reject on next request | Reject on next request |

The backend must enforce this matrix even if the client has stale profile state or manually invokes the endpoint.

## 6. Client integration requirements

- Keep the current `isAdmin` navigation and render guard as a usability layer.
- Add a separate diagnostics loading state and explicit authorization/error states when live connection is approved.
- Validate every response with `validateReconciliationSummary` or `validateExceptionPage`.
- Never treat a client-side validator as an authorization or data-security control.
- Do not show stale cached data as live; include snapshot time, query version, partition completion state, and explicit incomplete status.
- Do not auto-retry an unbounded or timed-out historical scan from the browser.

## 7. Current branch decision and deployment boundary

The browser portal remains unconnected to live diagnostics. The admin-only Historical Diagnostics shell is still static. The protected Edge Function source exists only on the feature branch; neither endpoint is deployed.

The summary endpoint currently returns:
- bounded monthly source inventory;
- M1–M6 raw-exact overlap buckets;
- M7 explicitly unavailable because the current private schema has no Scrap cancellation source;
- explicit `not_run` statuses for normalized candidate analysis and exception counts/pages; and
- `complete=false` so partial diagnostics cannot be mistaken for a completed reconciliation.

The encrypted, filter-bound cursor codec is now implemented and tested; the exception endpoint validates supplied cursors but remains fail-closed until stable exception row queries are implemented. The next safe work is normalized candidate comparisons and exception query families. Before any production deployment, separately configure `DIAGNOSTICS_CURSOR_ENCRYPTION_SECRET` and `DIAGNOSTICS_ALLOWED_ORIGINS`, verify the Supabase function environment, and obtain explicit approval.

No Supabase schema, policies, grants, live functions, data, legacy RPCs, old portal, or APK were changed during this review.
