# V1 Diagnostics Edge Function Interface

**Date:** 10 December 2026  
**Branch:** feature/legacy-dispatch-weighbridge-rebuild  
**Status:** Interface specification plus a protected, non-deployed source scaffold. No secrets, deployment, SQL, or Supabase configuration changes are performed against the live project.

## 1. Proposed functions

Keep the diagnostics API separate from the existing report RPCs.

| Function | Method | Purpose |
|---|---|---|
| `historical-diagnostics-summary` | POST | Return source inventory, overlap counts, exception counts, and partition completeness for bounded filters |
| `historical-diagnostics-exceptions` | POST | Return one stable page of admin-only exception rows for one allow-listed exception family |

Both functions require a verified Supabase access token and a current active administrator profile. No anonymous or uploader access.

## 2. Request contract

### Summary request

```json
{
  "contract_version": "v1.reconciliation.1",
  "date_from": "2023-04-01",
  "date_to": "2026-12-10",
  "dataset": "all"
}
```

Rules:
- `date_from` and `date_to` are both required valid ISO calendar dates for the first implementation; null/unbounded requests are rejected.
- Both bounds are interpreted as a half-open interval: `[date_from, date_to + 1 day)` for inclusive UI dates. The implementation must normalize this once and return the effective bounds.
- Both dates must fall within the same calendar month. Historical coverage is assembled from monthly partitions by an orchestrator, not one unbounded request.
- `dataset` is exactly one of `all, cement, saved_invoice_lines, saved_allocations, clinker, scrap, dispatch_cancellations`.
- Reject unknown fields, unknown datasets, invalid calendar dates, reversed ranges, and requests outside the permitted historical window.
- No arbitrary SQL, table name, column name, sort expression, raw filter, or user ID is accepted.

### Exception-page request

```json
{
  "contract_version": "v1.reconciliation.1",
  "exception_family": "cement_saved_line_overlap",
  "date_from": "2026-11-01",
  "date_to": "2026-11-30",
  "limit": 100,
  "cursor": null
}
```

Allow-listed exception families:
- `blank_invoice_reference`
- `duplicate_cement_invoice_key`
- `duplicate_clinker_invoice_key`
- `duplicate_scrap_invoice_item_key`
- `scrap_invoice_total_conflict`
- `cement_saved_line_overlap`
- `clinker_saved_line_overlap`
- `cement_cancellation_match`
- `clinker_cancellation_match`
- `scrap_cancellation_match`
- `missing_canonical_date`
- `invalid_quantity`
- `ambiguous_normalized_invoice_reference`

The server enforces limit 1–500 and validates cursor binding to contract version, query version, family, dates, dataset, and last stable key. The feature branch now implements AES-256-GCM encrypted cursors with a fresh nonce, 15-minute expiry, 4,096-character cap, and authenticated filter binding. The runtime secret `DIAGNOSTICS_CURSOR_ENCRYPTION_SECRET` is required before cursor use and has not been configured in the live project. Cursor contents must not encode authorization claims. Reject a cursor if any bound filter changes.

## 3. Authentication and authorization sequence

For every request:

1. Require HTTPS and a bearer access token.
2. Verify the token with Supabase Auth using the supported server-side Auth API; do not decode a JWT and trust its unverified payload.
3. Obtain the authenticated user ID from the verified Auth result. Ignore/reject any caller-supplied user ID or role.
4. Resolve the current profile from the trusted `profiles` table using a narrowly scoped server-side query.
5. Require exactly one profile row, `is_active = true`, and `role = 'admin'`.
6. Perform authorization on every request; do not cache role decisions across requests.
7. Only then validate filters and run the fixed read-only query family.
8. Return the minimal contract envelope. Do not return the profile record or token claims.

Do not use `user_metadata` for authorization. If the selected server-side database access method requires a privileged key, keep it in Edge Function secrets only. Never put service-role or secret keys in Vite variables, response bodies, logs, or browser bundles.

## 4. Response and error contract

Success uses `application/json` and the existing `v1.reconciliation.1` response envelope.

Errors use a stable, non-sensitive shape:

```json
{
  "error": {
    "code": "FORBIDDEN",
    "message": "Administrator access is required.",
    "request_id": "opaque-request-id"
  }
}
```

Suggested status mapping:
- 400: invalid body, date range, dataset, exception family, or cursor.
- 401: missing, invalid, or expired access token.
- 403: no profile, inactive profile, or non-admin profile.
- 408/504: bounded query timeout; mark partition incomplete.
- 429: rate limit exceeded.
- 500: unexpected server error; return only a generic message and request ID.

Do not leak SQL, schema details, table permissions, profile existence distinctions, secrets, stack traces, or raw query errors to callers.

## 5. Read-only query constraints

- Fixed SQL/query definitions only; no dynamic identifiers from request data.
- Use independent source scans and one source/date partition per bounded query.
- Never union Cement and saved lines as additive facts.
- Never union separate Clinker invoices with saved CLN/CLINKER lines as additive facts.
- Match cancellation references independently to Cement and Clinker.
- Scrap item quantity totals remain null until item-wise UOM mapping is approved.
- Return decimal totals as strings.
- Record each source partition's status; any failure yields `complete: false`.
- Keep summary aggregates separate from exception detail.
- Use keyset pagination over verified stable identities; no deep OFFSET.
- No writes, upserts, temporary tables, DDL, index creation, or legacy RPC calls.

## 6. Partition orchestration

The first Edge Function version serves a single bounded monthly partition, not a 2023–present unbounded request. The current summary implementation returns independent inventory metrics and raw-exact overlap buckets M1–M6; it marks the response incomplete while normalized matches and exception counts/pages remain pending. M7 is explicitly unavailable because the current private schema has no Scrap cancellation source. A future admin-only orchestration flow may request each month sequentially and combine results only when all required source partitions succeed.

For every partition persist only a minimal audit snapshot if that persistence mechanism is separately approved. Until then, return the partition result to the caller and label it non-persistent. Do not create an audit table as part of this design.

## 7. Security and behavior test matrix

| Test | Setup | Expected |
|---|---|---|
| No Authorization header | Anonymous request | 401 |
| Malformed/expired token | Auth verification fails | 401 |
| Token user has no profile | Verified identity, zero profile rows | 403 |
| Inactive profile | `is_active=false` | 403 |
| Uploader profile | Active, role uploader | 403 |
| Viewer profile | Active, non-admin role | 403 |
| Active admin | Current active admin row | 200 |
| Role revoked after prior request | Next request resolves current profile | 403 |
| Body contains `user_id` or `role` | Caller attempts identity override | 400 |
| Invalid date / reversed range | Invalid filter | 400 |
| Range exceeds one month | Oversized partition | 400 |
| Unknown dataset/family | Arbitrary identifier | 400 |
| Limit 0 or >500 | Invalid page bound | 400 |
| Cursor reused with different filter | Cursor binding mismatch | 400 |
| Query timeout | Bounded query exceeds limit | Incomplete partition, never complete |
| Unexpected SQL exception | Internal error | 500 with opaque request ID only |
| Any mutation attempt | Not part of API | No write-capable code path exists |

## 8. Release gates before implementation

- [ ] Check current Supabase changelog and Edge Functions documentation for supported Auth verification and runtime APIs.
- [ ] Confirm project Edge Function deployment and secret-management configuration.
- [ ] Confirm exact `profiles` RLS/grants and the least-privileged server-side profile lookup strategy.
- [ ] Decide between verified user-scoped profile lookup and a narrowly scoped service-side lookup; document why.
- [ ] Review query plans for every monthly source scan.
- [x] Implement encrypted cursor codec and unit tests for round-trip, tampering, expiry, and filter binding.
- [ ] Implement automated tests for all authorization cases and request validation.
- [ ] Run Supabase security advisors if any database function, policy, grant, or schema object is proposed.
- [ ] Obtain explicit approval before creating/deploying any Supabase object or function.

## 9. Current status

The replacement portal remains browser-only and the Historical Diagnostics page remains a static admin-only shell. Protected, non-deployed Edge Function source exists in the repository. The summary endpoint performs bounded, read-only monthly inventory and overlap queries against private sources, including raw-exact M1–M6, normalized candidate comparisons for M1/M2, blank-invoice-reference counts, normalized Cement/Clinker duplicate invoice-key counts, Scrap duplicate invoice-item counts, and Scrap invoice-total conflict counts. The exceptions endpoint serves `blank_invoice_reference`, `duplicate_cement_invoice_key`, `duplicate_clinker_invoice_key`, `duplicate_scrap_invoice_item_key`, `scrap_invoice_total_conflict`, `cement_cancellation_match`, `clinker_cancellation_match`, `invalid_quantity`, `ambiguous_normalized_invoice_reference`, and `missing_canonical_date` with hashed stable IDs and encrypted keyset pagination; overlap-only and Scrap-cancellation families remain unavailable. Both functions are configured with `verify_jwt = true`. They are not deployed and have not changed live database permissions, legacy RPCs, the old portal, or APK.


## 10. Implemented normalized-reference comparison

For M1 Cement and M2 Clinker, the feature branch now performs a second comparison after raw-exact matching. It normalizes invoice references by trimming, uppercasing, and removing non-alphanumeric characters, then reports independent buckets for normalized exact references, one-to-one formatting candidates, ambiguous groups, left-only keys, and right-only keys.

This is diagnostic only. It does not rewrite source references, merge rows, or use quantity/date/vehicle fallbacks. Raw-exact results remain separately visible. November 2026 read-only verification found no one-to-one formatting candidates and no ambiguous groups for either pass. The 1,190 right-only Clinker saved-line keys remain unresolved and are not treated as matches.

The browser response validator now checks the status, match mode, and safe non-negative counters for every raw or normalized overlap row.


## 11. First paginated exception family

The `blank_invoice_reference` family is now implemented for Cement, saved invoiced lines, Clinker, Scrap, and dispatch cancellations. The summary returns its count; the exception endpoint returns bounded rows with source key, source-prefixed hashed primary-key ID, source date, reason code, and severity. Raw invoice references and uploader identity fields are not returned.

The page uses a stable cursor key derived from the verified primary key in each source table, orders lexicographically, fetches at most `limit + 1`, and encrypts the next key in the filter-bound cursor. No OFFSET pagination is used. The live November 2026 read-only count query returned zero. The cursor secret remains unconfigured, so a deployed endpoint would fail closed until that secret is set.


## 12. Scrap duplicate invoice-item exception family

The `duplicate_scrap_invoice_item_key` family is now implemented using the business key `InvNo + ItemCode`. It returns one row per duplicate normalized key group, with duplicate row count and raw-pair variant count. A group with a single raw pair is a warning; multiple raw pairs within one normalized group are marked for review.

The API does not return raw invoice/item values, does not aggregate Scrap quantities, and does not infer UOM. The November 2026 read-only verification found 4 groups with 2 rows each and one raw pair variant per group. Summary counts are dataset-aware and remain `not_run` when the selected dataset does not include Scrap.


## 13. Scrap invoice total conflict family

The `scrap_invoice_total_conflict` exception family groups exact stored invoice numbers and flags only groups with more than one distinct non-null `total_value`. It returns a hashed invoice identity, line count, distinct total-value count, and minimum/maximum exact decimal strings. It never exposes the raw invoice number or sums invoice totals across material lines.

The November 2026 read-only verification returned no conflicts. The summary includes this family only for `all` and `scrap` dataset requests; other datasets report it as `not_run`.


## 14. Cement and Clinker normalized duplicate invoice-key families

The `duplicate_cement_invoice_key` and `duplicate_clinker_invoice_key` families flag normalized-key groups containing more than one distinct raw invoice reference. Each page row carries a hashed normalized identity, source date, row count, raw-reference variant count, and review severity. The API does not return raw invoice references or choose a preferred match.

The November 2026 read-only checks returned zero groups for both sources. The families are dataset-aware in the summary and have encrypted keyset pagination.


## 15. Cancellation match exception families

The `cement_cancellation_match` and `clinker_cancellation_match` families page cancellation records without an exact invoice-number match in the corresponding direct dispatch source. The response contains a hashed cancellation identity, cancellation date and invoice type, plus booleans indicating a match in the other direct dispatch source and in saved invoice lines. It does not expose raw invoice references.

The November 2026 read-only audit found 2 cancellations without a direct Cement row and 9 without a direct Clinker row; all 9 cancellation records matched saved invoice lines. Treat these as source-reconciliation review items, not as proof that the cancellation itself is invalid.


## 16. Invalid dispatch quantity family

The `invalid_quantity` family flags null, zero, or negative quantities in Cement, Clinker, and saved invoiced-line sources. Values are returned as exact decimal strings (or null), with hashed row identities and encrypted keyset pagination. Scrap is intentionally excluded from summary completion and page coverage while its item UOM is unresolved; a non-positive Scrap quantity is not automatically invalidated.


## 17. Ambiguous normalized invoice reference page

The `ambiguous_normalized_invoice_reference` page returns hashed candidate identities for shared normalized keys in M1 and M2 only. Fields include `source_key` (`cement_saved_lines` or `clinker_saved_lines`), `source_record_id`, `source_date`, `reason_code`, `severity`, `left_row_count`, `right_row_count`, `left_raw_variant_count`, and `right_raw_variant_count`. No raw invoice value is returned. This is a review-only candidate page and does not resolve or apply a match.


## 18. Paginated undated canonical-date exceptions

The `missing_canonical_date` exception family now has a detail-page query in addition to the all-history summary counts. It pages rows with a null canonical date from six independently identified populations: Cement, saved invoiced lines, saved allocations, Clinker, Scrap, and dispatch cancellations.

Rows contain only the source key, a source-prefixed hash of the stable primary key, a null source date, the `MISSING_CANONICAL_DATE` reason, and review severity. Raw invoice references, line keys, quantities, and actor data are not returned. Stable keyset pagination uses the source key plus primary-key hash and the existing encrypted cursor envelope.

The detail query is all-history by definition; the request's required calendar-month bounds are used only to bind the cursor contract, not to filter these null-date rows. Monthly reports continue to exclude these records. The query runs in a bounded `REPEATABLE READ, READ ONLY` transaction with 8-second statement timeout and 1-second lock timeout. This is not a live deployment and does not change source data.
