# V1 Historical Audit Snapshot — 10 December 2026

**Project:** Andhra Cements Commercial Reports  
**Database:** existing production Supabase project, read-only inspection only  
**Branch:** `feature/legacy-dispatch-weighbridge-rebuild`  
**Purpose:** establish a dated baseline for the new portal's reconciliation work.  
**Important:** These are database snapshots, not a migration, import approval, or report totals to add together.

## 1. Source coverage

Independent read-only aggregates were run against each source table. The query window was the full currently stored history.

| Source | Rows / grain | Date range | Notes |
|---|---:|---|---|
| Cement Dispatch | 121,446 invoice rows | 12-Apr-2023 to 10-Dec-2026 | 2026 contains 45,830 rows; no blank invoice keys or null/non-positive quantities in the year-grouped audit. |
| Legacy saved lines | 145,547 rows | 12-Apr-2023 to 10-Dec-2026 | 145,215 invoiced rows and 332 allocated rows. Never treat all rows as invoice facts. |
| Clinker Dispatch | 7,770 invoice rows | 01-Apr-2026 to 23-Nov-2026 | All 7,770 had distinct invoice numbers in the year-grouped audit; quantity 281,737.000 MT. |
| Scrap Sales | 371 material-line rows | 25-May-2023 to 18-Nov-2026 | 257 invoice groups in the earlier key audit; quantity UOM remains unresolved. |
| Cancelled Dispatch Invoices | 100 cancellation events | 01-Apr-2026 to 09-Dec-2026 | 85 COBI and 15 STN events. |

### 2026 annual source aggregates

| Source / subset | Rows | Quantity / financial audit |
|---|---:|---:|
| Cement Dispatch | 45,830 | 1,062,120.230 MT |
| Saved invoice lines | 59,312 | 1,550,524.760 MT |
| Saved allocations | 324 | 10,641.900 MT |
| Clinker Dispatch | 7,770 | 281,737.000 MT |
| Scrap material lines | 123 | Basic value ₹21,005,083.00; GST ₹3,738,502.44 |

The saved-line annual quantity is a legacy-source aggregate and must not be added to Cement or Clinker source totals. Scrap financial aggregates above are source-line sums and are not yet a validated invoice-level financial report.

## 2. Critical saved-line source-reference gap

The 2026 saved-line audit found **25,548 invoiced rows with blank `source_ref`**:
- April: 4,561
- May: 4,453
- June: 4,885
- July: 6,043
- August: 5,603
- September: 3

These rows have unique `line_key` values, but those keys are generated `invoiced:<hash>` identifiers and do not restore the missing invoice number. For the blank-reference population, Truck is present, while Order No and Carrier Code are blank on all rows checked. A unique line_key is not proof of an invoice match.

**V1 consequence:** do not use these rows for invoice-level joins, source deduplication, or automatic cancellation matching. Keep them in a separate unresolved historical population until a trustworthy source key is found.

## 3. Clinker overlap finding — strong aggregate evidence

For 01-Apr-2026 through 31-Aug-2026, the blank-source-ref `CLN` subset of legacy saved invoice lines was compared by report date to the separate Clinker invoice table by invoice date.

| Measure | Legacy saved CLN with blank source_ref | Separate Clinker table |
|---|---:|---:|
| Rows | 6,039 | 6,039 |
| Quantity | 219,244.300 MT | 219,244.300 MT |
| Daily comparisons | 153 | 153 exact daily row-count and quantity matches |
| Daily mismatches | 0 | 0 |

This is compelling aggregate evidence that the two populations represent the same daily Clinker activity for this period, but it is **not invoice-level proof** because the saved-line source_ref is blank. Do not union or add the two populations. Preserve the separate Clinker table as the invoice-level source for V1 Clinker detail, and mark the corresponding legacy saved-line population as a reconciliation counterpart, not an additive source.

September is not included in this exact-match test: only three blank-reference saved lines were present in the full September legacy subset. The remaining September CLN saved lines require their own comparison and must not be assumed to have the same relationship.

## 4. Cancellation match coverage

The 100 cancellation events were matched independently using normalized invoice number:

| Comparison | Matched events | Unmatched events |
|---|---:|---:|
| Cancellation register ↔ Cement Dispatch | 18 | 82 |
| Cancellation register ↔ Clinker Dispatch | 0 | 100 |
| Cancellation numbers matching both datasets | 0 | — |

The 82 Cement-unmatched and 100 Clinker-unmatched comparisons are diagnostic exceptions, not permission to discard cancellation events. The cancellation file may include invoices not present in the currently stored source table, or historical source coverage may be incomplete. Retain the full register and investigate before applying any report exclusion rule.

## 5. Scrap duplicate candidate keys

Eight normalized `invoice_no + item_code` groups were found with two rows each in the current Scrap table. Each pair had one distinct `total_value` value (no total-value disagreement in those pairs). The groups include invoice numbers DCMISC2600050, DCMISC2600051, DCMISC2600053, and DCMISC2600054.

These remain duplicate candidates. Equal invoice totals do not prove the rows are duplicates; compare all business fields and source provenance before deciding whether one represents a duplicate import. Do not delete, collapse, or change the historical rows.

## 6. V1 decisions and gates

1. Cement invoice facts: use `private.cement_dispatch_details` as the authoritative source; do not add saved-line quantities.
2. Legacy saved lines: keep invoiced and allocated populations separate. Treat 25,548 blank-reference 2026 invoiced rows as unresolved for invoice-level matching.
3. Clinker: use `private.clinker_dispatch_invoices` for invoice-level Clinker detail; never add the exact daily-matching Apr–Aug legacy CLN counterpart.
4. Cancellations: preserve all 100 events. Only apply exclusions after dataset-specific matches are verified and the unmatched population is resolved.
5. Scrap: keep material lines separate, maintain all eight duplicate-key candidates for review, and do not aggregate quantities across item codes or assume a UOM.
6. No historical rows are rewritten, imported, deleted, or migrated as part of this audit.

## 7. Reproducibility and limitations

- All queries were read-only SELECT statements.
- Inventory aggregates were run independently by source; no giant multi-table query was used.
- Numeric totals were aggregated by PostgreSQL numeric types.
- This snapshot is dated 10-Dec-2026. It must be refreshed before any historical migration or live reporting release.
- No row-level source export, raw workbook verification, or invoice-level reconciliation of blank source references was performed in this pass.
- The legacy source tables and RPCs remain unchanged.
