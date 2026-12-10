# V1 Diagnostics Authorization Review

**Date:** 10 December 2026  
**Branch:** feature/legacy-dispatch-weighbridge-rebuild  
**Status:** Source-code review and implementation decision; no backend endpoint or Supabase object created.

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

## 3. Preferred implementation boundary for review

Before implementation, select one server-side boundary and review it explicitly:

**Preferred candidate: a dedicated Supabase Edge Function**
- Require a valid Supabase bearer access token.
- Resolve the authenticated identity from the verified token using Supabase Auth; do not trust request-body identity fields.
- Read the matching `profiles` row using a narrowly privileged server-side mechanism.
- Require `is_active = true` and `role = 'admin'` for both summary and exception endpoints.
- Use a server-only secret for any privileged database access; never return it to the browser.
- Execute only fixed, bounded, read-only query operations. Do not accept arbitrary SQL, table names, column names, or caller-supplied predicates.
- Enforce date-window and page-size caps on the server.
- Return the versioned `v1.reconciliation.1` response with decimal totals serialized as strings.
- Minimize fields and omit actor IDs, raw payloads, and unrelated profile/customer data.
- Apply rate/timeout controls and log a non-sensitive audit event for access and failures.

This is a candidate design, not a claim that the existing Supabase project is configured for it. Exact Edge Function deployment, secrets, grants, and runtime behavior require a separate review and explicit approval.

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

## 7. Decision for this branch

No server endpoint is being created yet. The current app is a browser-only Vite portal; adding a browser-side RPC call now would not satisfy the required server-side review. The next safe implementation work is to prepare the Edge Function/RPC request and response interface plus security test cases, then review the actual Supabase project configuration and function deployment capabilities before requesting approval for any production object or deployment.

No Supabase schema, policies, grants, functions, data, legacy RPCs, old portal, or APK were changed during this review.
