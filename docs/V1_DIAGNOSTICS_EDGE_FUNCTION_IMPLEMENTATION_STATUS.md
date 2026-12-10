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

The summary endpoint now returns monthly inventory, M1–M6 raw-exact overlap buckets, normalized candidate comparison buckets for M1 Cement and M2 Clinker, and completed counts for `blank_invoice_reference`, `duplicate_cement_invoice_key`, `duplicate_clinker_invoice_key`, `duplicate_scrap_invoice_item_key`, `scrap_invoice_total_conflict`, `cement_cancellation_match`, `clinker_cancellation_match`, and `invalid_quantity` when the selected dataset includes supported sources. It explicitly sets `complete=false`; other exception counts remain `not_run`. M7 is `unavailable` because the current private schema has no Scrap cancellation source. The exception-page endpoint serves those three families; all other families remain fail-closed.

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
- Remaining exception families and counts, rate limits, timeout integration tests, and full authorization integration tests remain to be implemented and reviewed.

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
- Returns `complete=false`; `dataset=all` includes raw-exact M1–M6 overlaps plus normalized-reference comparisons for M1 Cement and M2 Clinker, while a single-dataset request returns inventory only. Exception families remain `not_run`. M7 is explicitly unavailable because there is no Scrap cancellation source in the current private schema.
- The separate exceptions endpoint remains fail-closed with `503 DIAGNOSTICS_QUERY_NOT_READY`.

The source-specific CTEs were separately validated using read-only SQL for November 2026. Query plans show the existing saved-line date index is used; Cement, Clinker, Scrap and cancellations use bounded sequential scans. No index or schema changes were made.

The feature CI now type-checks both Edge Function entrypoints and runs a Deno unit test for the inventory response mapper, in addition to the existing Node contract tests and portal build. Latest run verification is tracked separately; no function deployment or secrets configuration has been changed.


## 9. Raw-exact overlap stage

The summary endpoint now computes the six available raw-exact comparison passes M1–M6 for `dataset=all`. It reports left-only, one-to-one, multiple, right-only, and blank-reference buckets. Source-filtered requests mark cross-source passes as not run. M7 is explicitly unavailable because the current private schema has no Scrap cancellation table/source. No placeholder zero is returned for M7.

Each inventory and overlap batch uses its own PostgreSQL `REPEATABLE READ, READ ONLY` transaction, an 8-second statement timeout, and a 1-second lock timeout. The response labels the combined result as best-effort across two read-only transactions; it does not claim one shared database snapshot.

The exception endpoint still returns `503 DIAGNOSTICS_QUERY_NOT_READY`. Normalized candidate joins and encrypted cursor validation are implemented; exception rows and exception counts remain pending.

The Deno test suite covers inventory mapping, unresolved Scrap UOM behavior, safe numeric counts, raw-exact overlap mapping, and the unavailable Scrap cancellation state. CI Build #124 passed Deno type-checking, Deno tests, Node contract tests, and the Vite build for the raw-overlap implementation.


## 10. Encrypted exception cursor foundation

The feature branch now contains `cursor-crypto.ts`:
- AES-256-GCM authenticated encryption with a fresh 96-bit nonce per cursor.
- Cursor payload is encrypted, so internal invoice/reference sort keys are not readable from the token.
- Associated authenticated data binds the token to contract version, query version, exception family, date range, and page limit.
- Cursor lifetime is 15 minutes; token length is capped at 4,096 characters and the internal key is capped at 512 characters.
- The exception endpoint validates any supplied cursor against the exact request filters and rejects tampered, expired, or mismatched cursors.
- The runtime secret name is `DIAGNOSTICS_CURSOR_ENCRYPTION_SECRET`; it has not been created or set in Supabase. No cursor can be issued or consumed in a deployed function until that secret is configured.

The exception endpoint now serves `blank_invoice_reference`, `duplicate_cement_invoice_key`, `duplicate_clinker_invoice_key`, `duplicate_scrap_invoice_item_key`, `scrap_invoice_total_conflict`, `cement_cancellation_match`, `clinker_cancellation_match`, `invalid_quantity`, and `ambiguous_normalized_invoice_reference` using stable, hashed source/group identities and encrypted keyset cursors. Remaining unimplemented exception families remain fail-closed with `503 DIAGNOSTICS_QUERY_NOT_READY`. CI now runs cursor round-trip, tampering, expiry, filter-binding, secret-strength, and key-length tests. Build #150 passed the complete workflow: Edge Function type-check, Deno tests, Node contract tests, and Vite build.


## 11. Normalized reference candidate stage

The summary endpoint now computes separate normalized-reference comparisons for:
- M1: Cement dispatch invoice numbers vs saved non-Clinker invoice references.
- M2: Separate Clinker invoice numbers vs saved CLN/CLINKER invoice references.

Normalization is used only to identify possible relationships: trim, uppercase, and remove non-alphanumeric characters. It does not alter source values or cause rows to be merged.

Each pass reports:
- normalized left-only and right-only keys;
- exact raw-reference matches within the normalized key;
- one-to-one formatting candidates where the raw references differ; and
- ambiguous groups where either side has multiple rows or multiple raw variants.

The raw-exact pass remains independently visible. No quantity/date/vehicle fallback matching is used. The response query version is now `v1-monthly-reconciliation-2026-12-10.3`, and the browser contract validator checks every overlap row and counter.

Read-only November 2026 verification returned:
- Cement vs saved non-Clinker: 3,701 normalized exact matches, 46 left-only, 1 right-only, 0 one-to-one formatting candidates, 0 ambiguous groups.
- Clinker vs saved Clinker lines: 56 normalized exact matches, 0 left-only, 1,190 right-only, 0 one-to-one formatting candidates, 0 ambiguous groups.

The normalized queries were executed read-only against the live project for validation only. No data or schema was changed. Query-plan review remains required before broad historical orchestration.


## 12. First exception family: blank invoice reference

The summary endpoint now returns the date-bounded count for `blank_invoice_reference`. The exception-page endpoint serves this family across Cement, saved invoiced lines, Clinker, Scrap, and dispatch cancellations.

Stable row IDs are source-prefixed MD5 hashes of the source table's verified primary key:
- Cement, Clinker, and cancellations: `invoice_no` primary key.
- Saved invoiced lines and Scrap: `line_key` primary key.

The API does not expose raw invoice references, uploader IDs, or uploaded-by metadata in these exception rows. The cursor uses the same stable source-prefixed hash key, encrypted and bound to family, date range, contract/query version, and page size. Ordering is keyset-based; no OFFSET is used.

The live November 2026 read-only count query returned zero blank-reference rows across the five source sets. This validates the SQL shape, not the historical completeness of other months. Null-date cancellations remain outside this date-filtered family and are intended for a separate missing-canonical-date family.

The endpoint remains gated by the unconfigured `DIAGNOSTICS_CURSOR_ENCRYPTION_SECRET`; no deployment has been performed.


## 13. Scrap invoice-item duplicate exception

The feature branch now identifies duplicate Scrap invoice-item groups using the approved business key `InvNo + ItemCode`, normalized by trimming, uppercasing, and removing non-alphanumeric characters for candidate grouping. It reports one exception row per grouped key, not one row per duplicate line.

Each row contains a source-prefixed hash ID, source date, duplicate row count, raw invoice-item pair variant count, reason code, and severity. A group with one raw pair is a duplicate-key warning; multiple raw pairs collapsed into one normalized key are marked for review. Raw invoice numbers and item values are not returned. No quantity is summed and no UOM assumption is made.

November 2026 read-only verification found 4 duplicate Scrap invoice-item groups, each containing 2 rows and 1 raw pair variant. This is consistent with the monthly source inventory duplicate excess of 4. The count and keyset page queries are fixed, parameterized, date-bounded, and read-only.


## 14. CI verification after exception-family expansion

Build #185 passed after the blank-reference and Scrap duplicate exception families, dataset-aware summary counts, normalized overlap validators, and exception-page validators were added. The run completed:
- Deno type-checking for both Edge Function entrypoints and imported query modules;
- Deno unit tests for inventory, encrypted cursors, blank-reference mapping, and Scrap duplicate-group mapping;
- Node response-contract tests, including normalized overlaps, exception counts, source dates, and duplicate group counters; and
- the Vite portal build.

Run: https://github.com/gmrgstsolutions-netizen/Commercial-reports-portal/actions/runs/48593976571


## 15. Scrap invoice total conflict exception

The `scrap_invoice_total_conflict` family is now implemented. It groups Scrap rows by the exact stored invoice number and flags an invoice only when its non-null `total_value` has more than one distinct value across its lines. This matches the rule that invoice-level Totalvalue is counted once and must not be summed once per material line.

The page returns one row per invoice with a hashed invoice identity, line count, number of distinct total-value variants, and minimum/maximum total value serialized as exact decimal strings. It does not expose the raw invoice number and does not aggregate or interpret Scrap quantity/UOM.

Read-only November 2026 verification returned 0 conflicts and an empty first page. Both multi-line invoices observed in that month had a consistent invoice total across all their lines. This is a month-specific result, not a statement about the full historical period.

The summary now describes dataset-specific partial completeness accurately: selected Scrap/Cement/Clinker/saved-invoice/cancellation partitions include applicable partial exception counts; saved allocations remain inventory-only. The query version is `v1-monthly-reconciliation-2026-12-10.9`; the exception-page query version is `v1-exception-page-2026-12-10.6`.


## 16. Cement and Clinker normalized duplicate invoice-key exceptions

The `duplicate_cement_invoice_key` and `duplicate_clinker_invoice_key` families now identify distinct raw invoice references that collapse to the same normalized key after trimming, uppercasing, and removing non-alphanumeric characters. Each exception represents one normalized candidate group, not a selected invoice match.

Rows contain only a source-prefixed hash of the normalized key, source date, row count, raw-reference variant count, reason code, and review severity. Raw invoice references are not returned. The page uses stable keyset pagination and the encrypted cursor binding already used by the other exception families.

Read-only November 2026 verification returned zero duplicate groups for both Cement and Clinker. These counts are month-specific; the entire 2023-onward history still requires partition-by-partition execution. The summary now returns these counts as complete only when the selected dataset includes the respective source. The query version is `v1-monthly-reconciliation-2026-12-10.11`; exception pages use `v1-exception-page-2026-12-10.8`.


## 17. CI verification for the expanded invoice-key exception set

Build #208 passed after enabling normalized duplicate invoice-key pages for Cement and Clinker. The run completed Deno Edge Function type-checking, Deno unit tests, Node response-contract tests, and the Vite portal build.

Run: https://github.com/gmrgstsolutions-netizen/Commercial-reports-portal/actions/runs/48595154901

The November 2026 read-only verification returned zero normalized duplicate groups in Cement and zero in Clinker. No production changes or deployment were made.


## 18. Cement and Clinker cancellation-match exceptions

The `cement_cancellation_match` and `clinker_cancellation_match` exception families now return cancellation records that do not have an exact invoice-number match in the corresponding direct source. Each row uses a hashed invoice identity and reports invoice type, cancellation date, whether the same reference appears in the other direct dispatch source, and whether it appears in saved invoice lines. Raw invoice numbers are never returned. These are review exceptions only; the diagnostic does not alter cancellation status or dispatch totals.

The November 2026 read-only verification returned 2 cancellation records without a direct Cement row and 9 without a direct Clinker row. All 9 cancellation records in that month matched saved invoiced lines. This illustrates why absence from one direct source must not be interpreted as an unmatched cancellation across all sources. The families are enabled for `all` and their respective dataset filters. Summary query version: `v1-monthly-reconciliation-2026-12-10.12`; exception-page query version: `v1-exception-page-2026-12-10.9`.


## 19. Invalid dispatch quantity exceptions and full-history audit

The `invalid_quantity` family is implemented for Cement, Clinker, and saved invoiced lines. It flags null, zero, or negative dispatch quantities and preserves exact decimal strings. Scrap is intentionally excluded because its item UOM is still unresolved; the summary does not mark this family complete for `all` or `scrap` dataset requests. The paginated page currently covers the three supported sources only.

A read-only full-history audit returned:
- Cement: 121,448 rows; no missing dispatch dates, null quantities, or non-positive quantities.
- Clinker: 7,770 rows; no missing invoice dates, null quantities, or non-positive quantities.
- Saved invoiced lines: 145,217 rows; no missing report dates, null quantities, or non-positive quantities.
- Scrap: 371 rows; no missing invoice dates or null quantities; one non-positive quantity, deliberately not classified until its UOM is known.
- Dispatch cancellations: 100 rows; no missing invoice dates.

The November 2026 exception query returned no invalid-quantity rows in Cement, Clinker, or saved invoiced lines. Summary query version: `v1-monthly-reconciliation-2026-12-10.13`; exception-page query version: `v1-exception-page-2026-12-10.10`.


## 20. CI verification for invalid quantity diagnostics

Build #229 passed after the invalid-quantity exception family was added and its decimal-string validation corrected. Deno Edge Function type-checking, Deno tests, Node response-contract tests, and the Vite portal build all completed successfully.

Run: https://github.com/gmrgstsolutions-netizen/Commercial-reports-portal/actions/runs/48596382655


## 21. Ambiguous normalized cross-source invoice references

The `ambiguous_normalized_invoice_reference` exception family is now enabled for the M1 Cement ↔ saved non-Clinker invoice comparison and M2 Clinker ↔ saved CLN/CLINKER comparison. It groups each side by the established normalized candidate key, then flags only shared keys where either side has multiple rows or multiple distinct raw reference variants. It reports source-side row and raw-variant counts, a source date, and a hash of the normalized key. It never returns raw invoice references or chooses a preferred match.

The November 2026 read-only verification returned:
- Cement ↔ saved non-Clinker: 3,701 shared normalized groups; 3,701 one-to-one groups; 0 ambiguous groups.
- Clinker ↔ saved CLN/CLINKER: 56 shared normalized groups; 56 one-to-one groups; 0 ambiguous groups.

These checks remain candidate reconciliation only. They do not change invoice matching, cancellation treatment, or dispatch quantities. Summary query version: `v1-monthly-reconciliation-2026-12-10.14`; exception-page query version: `v1-exception-page-2026-12-10.11`.
