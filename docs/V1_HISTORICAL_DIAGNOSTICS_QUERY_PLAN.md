# V1 Historical Diagnostics — Read-only Query Plan

**Date:** 10 December 2026  
**Branch:** feature/legacy-dispatch-weighbridge-rebuild  
**Status:** Design only; no SQL migration is applied and no Supabase object is created.

## 1. Purpose and hard boundary

This plan translates the V1 diagnostics contract into bounded, independently verifiable read operations. It is not a report source, import plan, migration, or authorization to change production.

- Keep the old portal, APK, legacy RPCs, production schema, and production data untouched.
- Do not query private tables from the browser.
- Do not create indexes, views, tables, RPCs, or Edge Functions under this plan.
- Any future endpoint must be separately reviewed for authorization, query plans, output minimization, and operational cost before implementation.
- A failed partition means the snapshot is incomplete. Never publish partial counts as a complete historical inventory.

## 2. Canonical date windows

Use half-open windows `[from, to)` to avoid overlap at month boundaries.

- Historical start: 2023-04-01.
- Default upper bound: the day after the requested through-date, supplied explicitly by the caller.
- Partition by calendar month for the first pass; permit a smaller day-range retry only for a timed-out month.
- Record each partition's source key, lower bound, upper bound, start/end timestamps, status, row count, and query version.
- Do not advance a source's overall status to complete until every required partition has succeeded.
- A date field being null is a separate exception population; it must not silently disappear from a completeness statement.

## 3. Independent source inventory passes

Run one source at a time. Do not combine source scans into a single large join.

| Pass | Source | Date basis | Grain | Quantity handling |
|---|---|---|---|---|
| A1 | `private.cement_dispatch_details` | `dispatch_date` | Cement invoice | Sum typed `qty` in MT within the same bounded partition |
| A2 | `private.report_saved_lines`, `kind='invoiced'` | `report_date` | Legacy saved invoice line | Sum only as a separate legacy comparison |
| A3 | `private.report_saved_lines`, `kind='allocated'` | `report_date` | Allocation row | Count separately; never call these invoice facts |
| A4 | `private.clinker_dispatch_invoices` | `invoice_date` | Clinker invoice | Sum typed `qty` in MT; retain `dispatch_date` as a different attribute |
| A5 | `private.scrap_sales` | `invoice_date` | Scrap material line | Count rows and invoices; do not sum quantities across ItemCodes |
| A6 | `private.cancelled_dispatch_invoices` | `invoice_date` (nullable) | Cancellation event | Count events; preserve null-date events in a separate pass |

For each pass, return only the minimum required aggregate fields: source key, partition bounds, row count, business-key group count when defined, blank-key count, duplicate-key group count, duplicate excess count, min/max date, and permitted quantity total. Use PostgreSQL numeric values internally and serialize totals as decimal strings.

### Saved invoice lines

A2 and A3 are two filtered passes over the same physical table. The physical table's total must be reconciled to the two subset counts for a common snapshot boundary. Do not present the physical row count as a third additive dataset.

### Scrap

Count material lines and distinct invoice references independently. For duplicate candidate keys, group by normalized invoice number plus ItemCode only as a diagnostic candidate; preserve every row in the exception output. A repeated invoice total must be checked at invoice grain and counted once in financial totals. No cross-material quantity sum is valid until the user supplies each item's UOM mapping.

### Cancellations

Inventory cancellation events independently of invoice matches. Null or blank invoice numbers and null dates remain visible as quality exceptions. Cancellation matching is performed independently against Cement and Clinker, and does not delete or mutate either source.

## 4. Match-key policy

Do not assume that uppercasing, trimming, punctuation removal, or zero-padding is safe for every historical source.

1. Preserve the original invoice reference in diagnostics.
2. Compute a candidate normalized reference in a read-only query only after documenting the exact normalization expression.
3. Report blank source references before matching.
4. Report raw exact-match results separately from normalized candidate-match results.
5. Treat a normalized key mapping to more than one record on either side as ambiguous; do not select an arbitrary row.
6. Never infer a match from quantity/date/vehicle alone for the primary invoice-reference overlap matrix. Such attributes may appear as secondary investigation hints only.

The current inspected indexes support raw primary-key equality on Cement, Clinker, and cancellation tables. They do not establish that normalized-expression joins are indexed. The Scrap table has no dedicated invoice/item index in the inspected inventory. All match passes must remain date-bounded and query-plan reviewed before any execution against production.

## 5. Required independent overlap passes

Each comparison must return left-only, one-to-one, multiple-match, right-only, blank/unresolved buckets and a stable source-record reference. Keep counts separate from exception details.

| Pass | Left side | Right side | Critical rule |
|---|---|---|---|
| M1 | Cement invoice references | Saved invoiced `source_ref` | Diagnostic only; Cement remains report authority |
| M2 | Clinker invoice references | Saved invoiced `source_ref` where product is CLN/CLINKER | Never add both source totals |
| M3 | Cement invoice references | Clinker invoice references | Same number can validly identify one row in each dataset |
| M4 | Cancellation invoice references | Cement invoice references | A match cancels Cement inclusion only |
| M5 | Cancellation invoice references | Clinker invoice references | Evaluate independently from M4 |
| M6 | Cancellation invoice references | Saved invoiced `source_ref` | Legacy report exclusion comparison |
| M7 | Scrap cancellation invoice references | Scrap invoice references | One cancellation suppresses all item lines for that invoice |

M4 and M5 must not be collapsed into one global invoice match. If the same invoice number exists in both datasets, both dataset-specific cancellation outcomes must be visible.

## 6. Reconciliation of the saved-line report source

The existing monthly/yearly legacy report reads invoiced `private.report_saved_lines` and excludes rows whose `source_ref` matches dispatch cancellations. The existing Clinker customer report also uses saved invoice lines filtered to CLN/CLINKER and enriches customer attributes from the separate Clinker table.

Therefore:
- compare the new Cement source to saved-line Cement-like records without unioning them;
- compare separate Clinker invoices to saved-line CLN/CLINKER records without unioning them;
- identify source periods where the saved-line report population differs from the new invoice table;
- retain the legacy RPC outputs as an independent reconciliation target; and
- do not modify the legacy RPC definitions or silently change their cancellation behavior.

## 7. Exception query families

Build exception detail as separate, cursor-paginated reads. Each family must have a deterministic ordering using a verified unique source identity.

- Blank invoice references and blank `source_ref`.
- Duplicate candidate invoice keys in Cement and Clinker.
- Duplicate Scrap invoice+ItemCode candidate keys.
- Repeated Scrap invoice-level totals that disagree.
- Cancellation events unmatched, matched once, or matched multiple times in each applicable dataset.
- Missing canonical dates and invalid required quantities.
- Saved-line/source invoice date or quantity disagreements.
- Ambiguous normalized invoice references.
- Partition failures and timed-out partitions.

Do not expose uploader UUIDs, actor identifiers, raw uploaded payloads, or unrelated customer/tax fields in diagnostics responses. Keep raw invoice references only in admin-only exception details where needed for reconciliation.

## 8. Stable pagination

- Use keyset pagination, not deep OFFSET pagination.
- Cursor must be opaque to the browser and bound to contract version, query version, filter set, partition, and last stable ordering key.
- Reject a cursor if any bound filter or query version changes.
- Do not claim snapshot-consistent pagination unless the endpoint actually pins a consistent database snapshot. Otherwise include snapshot timing and explicitly label the result as a best-effort read across the recorded interval.
- Enforce page size 1–500 on the server, not only in the client validator.
- Summary and exception rows remain separate endpoints/responses.

## 9. Security and endpoint review checklist

Before any endpoint implementation is proposed for approval:

- [ ] Confirm the portal's authenticated session and active-profile role lookup pattern.
- [ ] Authorize the admin role inside the server boundary on every request; do not trust browser navigation visibility.
- [ ] Prefer a narrowly scoped server-side route or RPC; never expose the private schema to browser queries.
- [ ] If SECURITY DEFINER is necessary, document why, set a fixed search_path, qualify object references, check auth identity and active role internally, and restrict EXECUTE grants.
- [ ] Verify that unauthenticated, anonymous, uploader, and inactive-profile requests are rejected.
- [ ] Review EXPLAIN plans for each bounded source pass and overlap pass.
- [ ] Confirm statement timeout and partition limits; a timeout produces an incomplete snapshot, not a partial success.
- [ ] Minimize returned columns and redact actor/raw payload data.
- [ ] Review Supabase security advisors and dependency impact before any schema or grant change.
- [ ] Obtain explicit approval before applying any Supabase migration or creating a production endpoint.

## 10. Acceptance criteria before live connection

1. Independent source counts reconcile to their own bounded source queries.
2. Saved invoiced and allocated subsets are distinct and reconcile to the physical table count at the same snapshot boundary.
3. All required partitions have succeeded or the response is explicitly incomplete.
4. Every overlap comparison reports all match multiplicity buckets.
5. Same-number Cement and Clinker invoices remain dataset-specific.
6. Cancellation matches are independently evaluated for Cement and Clinker.
7. Scrap item quantities are not aggregated across unresolved UOMs.
8. Scrap invoice-level financial totals are counted once per invoice.
9. Duplicate candidate keys remain visible; nothing is auto-deleted or corrected.
10. Exception pagination is stable and tested across adjacent pages.
11. Client and server both enforce the versioned response contract and page bounds.
12. Authorization and query plans pass review.
13. No old portal, APK, legacy RPC, production data, or production schema is changed.

## 11. Current implementation status

- The replacement portal has an admin-only static Historical Diagnostics shell.
- A client-side validator and Node contract tests exist in the feature branch.
- The validator is not a security boundary and does not authorize live data access.
- This document is a query design only. No SQL has been applied, no endpoint has been created, and no production data has been read or written as part of this implementation step.


## 10. Monthly inventory query implementation (feature branch only)

A first executable, read-only inventory pass is now implemented in `supabase/functions/_shared/read-only-inventory.ts` and called by the protected `historical-diagnostics-summary` Edge Function.

- Reads the platform-provided `SUPABASE_DB_URL` only inside the Edge Function runtime; it is never sent to the browser.
- Uses a pinned Postgres.js dependency and disables prepared statements for transaction-pool compatibility.
- Uses one connection per function isolate.
- Every inventory and overlap batch runs in its own explicit PostgreSQL `REPEATABLE READ, READ ONLY` transaction with an 8-second statement timeout and 1-second lock timeout. The combined response is best-effort across two transactions, not a single shared snapshot.
- Uses parameterized date and kind values. Table names, column names, and SQL statements are fixed in source code.
- Enforces the request validator's one-calendar-month window.
- Returns row counts, candidate key-group counts, blank key row counts, duplicate candidate groups/excess rows, min/max dates, and MT quantity totals only for MT sources.
- Scrap quantity_total is always null because its item UOM mappings have not been supplied.
- The response sets `complete=false`. For `dataset=all`, it includes M1–M6 raw-exact overlap buckets; source-filtered requests return inventory only and mark cross-source passes `not_run`. M1 and M2 normalized candidate counts are now implemented, with ambiguity exception counts and a paginated hashed exception page. Other exception families remain partial or `not_run`; it must not be mistaken for a completed reconciliation.

### Read-only query-plan review

A read-only `EXPLAIN (COSTS, FORMAT JSON)` was run for the bounded November 2026 source queries. The observed plan shapes were:

| Source | Plan | Planner estimated rows | Approx. total cost | Decision |
|---|---|---:|---:|---|
| Cement dispatch | Sequential scan + aggregate | 3,551 | 6,987 | Bounded monthly scan accepted for this first pass; monitor timeout and revisit index only with approval |
| Saved invoiced lines | Bitmap heap/index scan using `report_saved_lines_packing_bag_date_product_idx` | 4,908 | 2,986 | Existing date/product partial index is used |
| Clinker invoices | Sequential scan + aggregate | 1 | 438 | Bounded monthly scan accepted for this first pass |
| Scrap sales | Sequential scan + aggregate | 9 | 32 | Small source; no UOM quantity aggregation |
| Dispatch cancellations | Sequential scan + aggregate | 9 | 4 | Small source; cancellation quantity is not applicable |

These are planner estimates, not measured execution times. No `EXPLAIN ANALYZE` or index changes were performed. No production index, table, policy, RPC, or migration was created.

### Independent November 2026 SQL validation

The exact source-specific CTE aggregates were separately run read-only against the live database for 2026-11-01 through 2026-11-30. They returned:

- Cement: 3,747 invoice rows, 3,747 normalized candidate groups, 88,752.11 MT.
- Saved invoiced lines: 4,948 rows, 4,948 candidate reference groups, 132,084.78 MT.
- Clinker: 56 invoice rows, 56 candidate groups, 2,043.22 MT.
- Scrap: 9 material lines, 5 normalized invoice+item groups, 4 duplicate candidate groups and 4 excess rows; quantity total intentionally null.
- Dispatch cancellations: 9 cancellation events and 9 candidate invoice groups.

These are a one-time verification snapshot, not hard-coded portal values or a claim that the sources should reconcile additively. The Scrap duplicate candidates remain review exceptions and are not auto-removed.

### Remaining implementation gates

- Implement the seven independently defined overlap passes with raw exact matches separated from normalized candidate matches.
- Implement signed, filter-bound keyset cursors and stable exception row identities.
- Add the exception endpoint's read-only query families.
- Add an authorization integration test harness and verify the function secret configuration in a non-production environment.
- Keep both endpoints undeployed until those gates and the explicit deployment approval are complete.


## 11. Raw-exact monthly overlap implementation

The summary endpoint now implements M1–M6 as independent, date-bounded raw-exact invoice-reference comparisons. Each query:
- filters each side using that source's own canonical date;
- excludes blank references from joins and reports their counts separately;
- groups each side by the original stored reference before joining;
- reports left-only, one-to-one, multiple-match, and right-only key groups;
- does not normalize references or auto-select a match; and
- executes in a separate read-only transaction with the same 8-second statement timeout.

The endpoint reports `match_mode=raw_exact`. M1 and M2 normalized candidate matches are reported separately from raw exact matches and must never be conflated with them.

### November 2026 raw-exact verification snapshot

| Pass | Left-only | One-to-one | Multiple | Right-only |
|---|---:|---:|---:|---:|
| M1 Cement ↔ saved non-Clinker invoiced lines | 46 | 3,701 | 0 | 1 |
| M2 Clinker ↔ saved CLN/CLINKER invoiced lines | 0 | 56 | 0 | 1,190 |
| M3 Cement ↔ Clinker | 3,730 | 17 | 0 | 39 |
| M4 cancellations ↔ Cement | 2 | 7 | 0 | 3,740 |
| M5 cancellations ↔ Clinker | 9 | 0 | 0 | 56 |
| M6 cancellations ↔ all saved invoiced lines | 0 | 9 | 0 | 4,939 |

Interpretation boundaries:
- The Cement/saved-line comparison shows 46 Cement references with no raw-exact saved-line match and one saved non-Clinker reference without a Cement match. This is a reconciliation list, not a reason to add saved-line quantities.
- The separate Clinker table has only 56 November invoices matching saved CLN/CLINKER references; 1,190 saved Clinker references are right-only in this period. The legacy saved Clinker population must remain separate from the newer Clinker invoice table.
- Seventeen raw invoice references occur in both Cement and Clinker in this month. They remain dataset-specific; a cancellation must be checked independently against both datasets.
- Nine cancellation references match saved invoice lines; seven match Cement and none match the separate Clinker table in this month. The two cancellation references without a Cement match remain visible.
- No Scrap cancellation table exists in the current `private` schema inventory. M7 is therefore returned as `unavailable` with `SCRAP_CANCELLATION_SOURCE_NOT_PRESENT`; it is not silently treated as zero matches. No table or migration was created.

A read-only EXPLAIN of M1 showed a full hash join, using the existing saved-line date index on the right and a bounded sequential scan of Cement on the left (planner total cost approximately 12,177). No new index was created. The six passes are separate statements, not one large multi-source join.

The response remains `complete=false`: several exception families are still pending, and source-filtered requests run inventory only while explicitly marking cross-source passes `not_run` because all datasets are not in scope.


## 12. Exception cursor security

The feature branch implements AES-256-GCM encrypted cursors with a fresh 12-byte nonce. Authenticated additional data binds each cursor to the contract version, query version, exception family, date range, and page limit. The encrypted payload contains only a bounded internal last-key plus issue/expiry timestamps. Cursors expire after 15 minutes and are capped at 4,096 characters.

The exception endpoint now returns rows for the implemented families using hashed identities and encrypted keyset cursors. The runtime secret `DIAGNOSTICS_CURSOR_ENCRYPTION_SECRET` is not configured in Supabase; this remains an explicit deployment gate. No raw invoice number or actor identity is exposed in the cursor.


## 13. Ambiguous normalized reference exception family

The exception endpoint exposes shared normalized candidate keys with non-unique row or raw-reference cardinality for M1 and M2. It returns source-side counts and hashed candidate identity only. The family is review-only; raw exact matching remains the authoritative first comparison, and no normalized candidate is automatically accepted.

## 14. Separate all-history undated-source scope

The feature branch now returns `undated_source_counts` separately from the requested calendar-month inventory. This is an all-history quality check, not a monthly bucket and not a date-range-filtered result.

- Sources are counted independently: Cement, saved invoiced lines, saved allocations, Clinker, Scrap, and dispatch cancellations.
- Each source uses only its canonical date column and counts rows where that column is `NULL`.
- Saved invoiced lines and saved allocations remain separate populations.
- A dataset-filtered request marks unrelated sources `not_run` with a null count; it does not report them as zero.
- The `missing_canonical_date` exception count is the sum of only the selected, successfully queried source populations.
- Monthly inventory queries continue to use date-bounded partitions and do not absorb undated rows.
- The read runs in a separate `REPEATABLE READ, READ ONLY` transaction with 8-second statement timeout and 1-second lock timeout. The combined endpoint remains best-effort across independent read-only transactions.
- No detail-page route is implied by this summary count; undated row-level pagination remains a separate follow-up task.
- The response remains `complete=false` because other diagnostic families and end-to-end acceptance checks are still pending.

This implementation performs no writes and does not alter production schema, old RPCs, portal deployment, or APK.
