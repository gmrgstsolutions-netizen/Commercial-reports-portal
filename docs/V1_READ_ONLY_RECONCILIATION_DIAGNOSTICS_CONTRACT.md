# V1 Read-only Reconciliation Diagnostics Contract

**Date:** 10 December 2026  
**Branch:** feature/legacy-dispatch-weighbridge-rebuild  
**Status:** API and UI contract for review; no executable migration, RPC, or portal connection is included.

## 1. Purpose

Define the first new-portal diagnostics surface for checking the historical Supabase sources independently. The diagnostics are not dispatch reports and must never be used as an additive fact source. They explain coverage, candidate-key collisions, cross-source overlap, cancellations, and field quality so that V1 report contracts can be approved safely.

The screen is read-only and admin-only by default. It must remain unavailable until a dedicated, reviewed read-only data endpoint is implemented. The browser must not query the private schema directly.

## 2. Source registry

Every metric must carry its own source identity, row grain, report date, and unit.

| Source key | Current legacy source | Grain | Date basis | Quantity |
|---|---|---|---|---|
| cement | private.cement_dispatch_details | Cement invoice record | dispatch_date | qty, MT |
| saved_invoice_lines | private.report_saved_lines where kind=invoiced | Legacy saved invoice line | report_date | qty, MT |
| saved_allocations | private.report_saved_lines where kind=allocated | Allocation record | report_date | qty, MT; never dispatch invoice count |
| clinker | private.clinker_dispatch_invoices | Clinker invoice record | invoice_date | qty, MT |
| scrap | private.scrap_sales | Scrap material line | invoice_date | quantity, UOM unresolved |
| dispatch_cancellations | private.cancelled_dispatch_invoices | Cancellation event | invoice_date, nullable | no quantity |

The saved invoice lines and allocations must be displayed as two distinct subsets of the same physical source table. Never label the total physical row count as invoice count.

## 3. Diagnostics screen structure

### 3.1 Inventory overview

Display one card/row per source:
- source key and physical table;
- row count and business-key group count (where defined);
- minimum and maximum canonical date;
- blank/null candidate key count;
- duplicate candidate-key group count and excess row count;
- quantity total only when unit and source grain are valid;
- audit execution timestamp and query/version identifier.

For saved lines, show invoiced rows and allocated rows separately. For Scrap, show item-line count and invoice count separately. Do not show a Scrap grand quantity until item-specific UOM mapping is approved.

### 3.2 Cross-source overlap matrix

Each comparison returns four buckets: left-only, matched-one-to-one, matched-multiple, and right-only. Include an additional unresolved bucket when source keys are blank or ambiguous.

Required comparisons:
1. Cement invoice references ↔ saved invoiced-line source_ref.
2. Clinker invoice references ↔ saved invoiced-line source_ref where product_code is CLN/CLINKER.
3. Cement invoice references ↔ Clinker invoice references.
4. Dispatch cancellation invoice numbers ↔ Cement invoice references.
5. Dispatch cancellation invoice numbers ↔ Clinker invoice references.
6. Dispatch cancellation invoice numbers ↔ saved invoiced-line source_ref.
7. Scrap invoice numbers ↔ Scrap cancellation invoice numbers.

Each bucket must be drillable to a paged exception list with dataset, raw invoice number, normalized invoice number, source record identifier, date, and match multiplicity. Do not export sensitive actor IDs in ordinary viewer downloads.

### 3.3 Validation exceptions

Expose independent lists for:
- blank or whitespace-only invoice references;
- candidate invoice key duplicates in Cement or Clinker;
- duplicate Scrap invoice+item candidate keys;
- repeated Scrap invoice totals that disagree within the invoice;
- cancellation events with no match, one match, or multiple matches by dataset;
- missing canonical date or non-positive/blank quantity where the source contract requires a value;
- report_saved_lines rows with blank source_ref;
- date/quantity disagreements between saved lines and the matching source record;
- fields that cannot be verified from typed legacy columns.

Every exception includes severity, reason code, source ID, source dataset, and resolution status. Diagnostics must not auto-correct source records.

## 4. API response shape

A future read-only endpoint should return a versioned envelope similar to:

```json
{
  "contract_version": "v1.reconciliation.1",
  "generated_at": "ISO-8601 timestamp",
  "source_snapshot": {
    "project_ref": "configured project reference",
    "query_version": "immutable query identifier"
  },
  "filters": {
    "date_from": "YYYY-MM-DD or null",
    "date_to": "YYYY-MM-DD or null",
    "dataset": "all or one source key"
  },
  "inventory": [
    {
      "source_key": "cement",
      "physical_source": "private.cement_dispatch_details",
      "grain": "invoice",
      "date_field": "dispatch_date",
      "unit": "MT",
      "row_count": 0,
      "business_key_group_count": 0,
      "blank_key_count": 0,
      "duplicate_key_group_count": 0,
      "duplicate_excess_row_count": 0,
      "min_date": null,
      "max_date": null,
      "quantity_total": null
    }
  ],
  "overlap_summary": [],
  "exception_counts": [],
  "page": {
    "limit": 100,
    "next_cursor": null
  }
}
```

The zero values above are schema examples only, not live database counts. Use decimal strings for numeric quantities in JSON to avoid JavaScript floating-point precision loss. Omit quantity_total or return null when the unit is unresolved.

Exception rows are fetched from a separate paginated endpoint, not embedded in the summary response. Cursor pagination must use a stable order (source_key, source_record_id) or another verified unique source identity. Never rely on OFFSET for deep historical scans.

## 5. Query execution strategy

A first full-table cross-source aggregate exceeded the current SQL statement timeout. It was read-only and made no changes. Do not solve this by repeatedly retrying an unbounded multi-table query.

Implementation requirements:
1. Run source inventory aggregates independently, not as one large multi-join.
2. Support bounded date windows and dataset-specific filters.
3. Separate exact counts from paged exception detail.
4. Use indexed source keys and date predicates only after verifying actual index definitions.
5. Where a full historical scan is required, use controlled date partitions and record each partition's completion status.
6. Use exact PostgreSQL numeric aggregation; serialize numeric outputs as strings.
7. Cache only immutable audit snapshots identified by query version and generated timestamp. Never present stale results as live.
8. Avoid adding production indexes or materialized views without separate approval and migration review.
9. If any partition fails or times out, mark the audit incomplete; never present partial totals as complete.

## 6. Access and security requirements

- Keep all source tables in the private schema.
- Do not grant browser roles direct access to private tables.
- Implement any future read-only endpoint as a narrowly scoped function/RPC with explicit authenticated active-profile authorization.
- Admin-only access for row-level exceptions and source identifiers unless a separate viewer permission is approved.
- Do not rely on user-editable user_metadata for role decisions.
- Avoid SECURITY DEFINER unless a documented privilege boundary requires it; if used, set a fixed search_path, verify auth.uid() and active role inside the function, restrict EXECUTE grants, and review with Supabase advisors.
- Return only fields required for diagnostics; no uploaded_by UUIDs, private actor details, or raw payloads in ordinary viewer responses.
- Audit access to exception exports.

## 7. Business rules enforced by diagnostics

### Cement and saved invoice lines
- Cement remains the authoritative Cement invoice source for V1 Cement reports.
- Saved invoice lines remain a separate legacy source and are diagnostic comparison only.
- The existing legacy monthly/yearly report RPCs are not rewritten by this contract.
- A matching invoice reference does not mean quantities should be added.

### Clinker
- Clinker invoice_date is the canonical date for the separate invoice table; dispatch_date is retained as a different date attribute.
- Legacy CLN/CLINKER saved lines remain separate until each period's relationship to the separate Clinker invoice source is reconciled.
- Never add both sources in one report total.

### Scrap
- One source row is one material line.
- Invoice totals are invoice-grain and count once per invoice.
- A repeated invoice+item candidate key is a review exception, not automatic deletion.
- Quantity remains unaggregated across ItemCodes and no UOM is displayed as assumed.

### Cancellations
- Cancellation events are preserved even when unmatched.
- Match invoice number independently to Cement and Clinker.
- Cancellation affects report inclusion; it never deletes the source invoice.
- Scrap cancellation is a separate comparison and suppresses all item lines for the matching invoice.

## 8. Acceptance tests

A release candidate is rejected unless all tests pass:
1. Each inventory card reconciles to an independent source query for the same snapshot timestamp.
2. Invoiced and allocated saved-line counts are separate and sum to the physical table count.
3. Cement ↔ saved-line overlap does not alter Cement quantity totals.
4. Clinker ↔ saved-line overlap does not double-count Clinker.
5. Same invoice number present in Cement and Clinker is represented as two dataset-specific matches.
6. A cancellation matching both datasets is counted as cancelling both independently.
7. Unmatched cancellation rows remain visible and are not discarded.
8. Scrap invoice financial totals are counted once, even for multi-item invoices.
9. Scrap quantities from different ItemCodes are never combined.
10. Repeated candidate keys remain visible as exceptions.
11. Failed/partial query partitions visibly mark the snapshot incomplete.
12. Pagination has no duplicate or missing rows across adjacent pages.
13. Viewer responses contain no private raw payloads or actor identifiers.
14. No legacy RPC, legacy table, production policy, or old portal behavior is modified.

## 9. Implementation boundary

The next coding step is a feature-flagged, static diagnostics shell that consumes only the versioned response contract above. It may use fixture data for layout validation but must label fixtures clearly and must not look like live production data. Live connection is blocked until the dedicated read-only endpoint and access review are approved.

No production Supabase changes, imports, or deployment are part of this specification.


## 10. Verified legacy index inventory

A read-only inspection of pg_indexes found these relevant indexes:

| Table | Index | Key / predicate | Diagnostic implication |
|---|---|---|---|
| cement_dispatch_details | primary key | invoice_no | Raw invoice equality is indexed; normalized expression joins may not use this index |
| report_saved_lines | primary key | line_key | Stable legacy line identity |
| report_saved_lines | report_saved_lines_source_ref_uidx | (kind, report_date, product_code, source_ref), nonblank source_ref | Date/kind/product-bounded source_ref reconciliation can use this composite index |
| report_saved_lines | report_saved_lines_date_kind | (report_date, kind) | Prefer bounded date partitions for saved-line scans |
| report_saved_lines | packing_bag_date_product | (report_date, product_code), invoiced only | Supports date/product scans, not all-purpose invoice joins |
| clinker_dispatch_invoices | primary key | invoice_no | Raw invoice equality is indexed; normalized expression joins may not use this index |
| scrap_sales | primary key | line_key | No separate invoice/item index was present in this inspected index list |
| cancelled_dispatch_invoices | primary key | invoice_no | Raw invoice equality is indexed |

The inspection did not find a general index on normalized invoice expressions for Cement, Clinker, Scrap, or cancellations, nor a direct invoice/item index for Scrap. Do not assume normalized joins are cheap. The diagnostics implementation should first use bounded date windows and compare raw equality only when source normalization has been independently validated. Any proposed index is a production schema change and requires separate approval, query-plan review, and migration.



## 11. Initial portal shell implementation

Implemented in the feature branch:
- `starter/andhra-cements-portal/src/HistoricalDiagnostics.jsx` provides the admin-only source registry and reconciliation-checklist shell.
- `starter/andhra-cements-portal/src/main.jsx` adds a Historical Diagnostics navigation entry and renders the shell only for an administrator.
- `starter/andhra-cements-portal/src/style.css` provides responsive table, checklist, and security-boundary styling.

The shell deliberately displays no invented historical counts and makes no Supabase calls. It states that live diagnostics are not connected and that the displayed registry is descriptive only. The source registry and checks are derived from this contract.

Build verification:
- Build #67 passed for the new component file in isolation.
- Builds #68 and #69 exposed a JSX conditional-wrapper syntax error in the main navigation render path.
- The wrapper was corrected in commit `3b3bc4949172430f64972a6f73a86fd11e819d88`.
- Build #70 passed for the corrected main render path and stylesheet as of 10-Dec-2026.

This is a staging-source implementation only. No deployment, live diagnostics endpoint, Supabase schema change, production data write, or old-portal change was made.


## 12. Client-side response contract guard and tests

The replacement portal now contains a dependency-free response validator at `starter/andhra-cements-portal/src/diagnostics/reconciliationContract.js`. It validates the future summary envelope and the separately paginated exception response before either is connected to the UI.

The guard checks:
- exact contract version and required snapshot metadata;
- ISO timestamp/date fields and non-negative integer inventory counts;
- exact decimal-string quantity serialization (never JavaScript numeric totals);
- unresolved Scrap UOM cannot carry an aggregate quantity;
- summary and exception-page pagination limits (1–500) and cursor types;
- required exception identity/severity fields; and
- prohibited actor identifiers and raw payload fields, including nested objects.

Node's built-in test runner covers valid envelopes and negative cases. The feature-branch workflow now runs these tests before the Vite build. This is a client-side contract guard only: it does not create an endpoint, query Supabase, grant permissions, or make the UI display live values. Server-side authorization and field minimization remain mandatory and cannot be replaced by client validation.

**Implementation status:** response validation and automated contract tests committed to the isolated feature branch; live backend remains intentionally disconnected. The first CI test run exposed over-escaped date/decimal regular expressions; these were corrected, and the subsequent branch build is the release gate for this validator.
