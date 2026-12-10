# V1 Backend Design Consistency Review

**Reviewed:** 10 December 2026  
**Branch:** `feature/legacy-dispatch-weighbridge-rebuild`  
**Scope:** Static comparison of the V1 implementation plan, dataset contracts and guarded SQL review draft. This is a design review only.

## Executive result

The overall direction is consistent: additive private storage, complete raw source retention, separate Cement/Clinker/Scrap datasets, append-only cancellation history, role-checked RPCs, and no legacy table rewrites. However, the current SQL draft is intentionally incomplete and must not be treated as a migration-ready schema.

## Gaps between the plan and SQL draft

| Area | Plan / contract | Current SQL draft | Required before implementation |
|---|---|---|---|
| Import lifecycle | Preview, validation, commit, rejection and row-level audit | Batch envelope and row audit exist, but no executable prepare/commit functions | Define state transitions, atomic publish, retry/resume and audit outcomes |
| Cement + Trade/Non-Trade | Separate enrichment store; fill blanks only; preserve supplementary-only fields; Qty remains Cement-authoritative | No Trade/Non-Trade enrichment table | Add full typed enrichment shape plus raw payload/provenance and deterministic conflict rules |
| Clinker | All 22 fields, InvoiceDate canonical | All 22 business fields represented with raw payload | Confirm numeric precision and uniqueness against source workbooks |
| Scrap | All 19 fields, item-specific quantity, invoice Totalvalue counted once | Line table and invoice-total field represented | Define invoice-level financial aggregation view/RPC and conflicting Totalvalue validation |
| Dispatch cancellation | Full source payload/history; cancellation applies to Cement and Clinker | Event table exists | Define duplicate event identity, corrections/revocations, and exact matching refresh behavior |
| Scrap cancellation | Separate event register; cancels all lines for invoice | Event table exists | Define duplicate event identity, corrections/revocations and line-level register output |
| Under Loading | Date-scoped replaceable snapshots, full 15 fields | No Under Loading snapshot or row tables | Add snapshot envelope, rows, per-date replacement transaction and safe completed-dispatch reconciliation |
| Reports | Separate report RPCs, OD/MTD/YTD, role permissions, cancellation filtering | Only reporting comments; no report views/RPCs | Define typed result contracts and query-grain safeguards |
| Security | Private tables, narrow function grants, no browser DML | Security deliberately omitted | Add RLS/grants/function ownership/search_path plan and test matrix before migration |
| Source precision | Preserve original numeric values and precision | Typed numeric columns use fixed scales such as numeric(18,3) and numeric(18,2) | Profile source precision; retain exact raw values and choose typed scale only after validation |

## Important design decisions to settle

### 1. One shared import envelope

The plan currently describes generic `v1_import_batches` and `v1_import_batch_rows`, while the SQL draft uses dispatch-specific `v1_dispatch_import_batches` and `v1_dispatch_import_row_audit`. Either approach can work, but implementation must choose one canonical model. Avoid creating duplicate batch/audit systems for the same datasets.

### 2. Trade/Non-Trade enrichment is a missing table

The SQL draft currently has no table for the supplementary workbook. This is not optional: the agreed requirement is to retain all additional Trade/Non-Trade columns while preserving populated Cement values and Cement Qty. Add a dedicated enrichment/source table with its own batch/row audit and a deterministic consolidated view or report query.

### 3. Under Loading snapshot is not represented

The SQL draft does not include the agreed 15-column Under Loading dataset or its per-date snapshot behavior. It needs a snapshot header plus snapshot rows, with replacement scoped to one explicitly selected applicable date. The completed-dispatch match must be deterministic and ambiguity-safe.

### 4. Fixed numeric scales need source validation

The draft uses fixed scales including `numeric(18,3)` for quantities and `numeric(18,2)` for values. User requirements call for preserving source precision. Keep `source_payload` as the fidelity record, but do not finalize typed scales until all workbook columns have been profiled. If the source carries more precision than the typed column, the typed value could be rounded even though raw JSON remains intact.

### 5. Cancellation events need correction semantics

Append-only events are a good audit foundation, but the contracts also allow authorized correction/removal of a cancellation. The implementation needs an explicit supersede/revoke event or versioned active-state model; physical deletion should not erase history. Match status should be recomputed safely when dispatch imports are later corrected or added.

### 6. Scrap invoice totals need a single-grain report contract

The line table stores invoice Totalvalue on each source row for traceability. The report implementation must first reduce to one deterministic invoice record per normalized invoice number, validate consistency across item rows, then aggregate invoice totals. It must not sum the repeated line-level copies.

## Recommended implementation order

1. Obtain and validate the actual historical source workbooks. This remains a hard blocker for final business-key and precision decisions.
2. Extend the guarded SQL draft with the missing Trade/Non-Trade enrichment and Under Loading snapshot structures, plus explicit cancellation correction semantics.
3. Resolve the shared-vs-dispatch-specific import audit naming and lifecycle.
4. Define report RPC contracts and their aggregation grain before writing SQL functions.
5. Complete a separate security design for private schema exposure, RLS, table grants, function EXECUTE ACLs, SECURITY DEFINER ownership and trigger dependencies.
6. Run static SQL validation and feature-branch build checks.
7. Request explicit approval before applying any schema or permission changes to Supabase. Historical import and portal deployment require separate approvals.

## Non-actions

- No SQL was executed or changed in Supabase.
- No migration file was added under `supabase/migrations/`.
- No table, RPC, policy, grant, trigger, row or production setting was modified.
- No historical data was imported.
- No portal behavior or deployment changed.
- The old portal and APK remain untouched.

**Conclusion:** continue design and source validation only. The current SQL draft is a guarded partial schema proposal, not a complete V1 backend migration.
