# Weighbridge direct-Cement two-stage allocation regression

**Date:** 22-Dec-2026  
**Environment:** Production read-only transaction; every run rolled back.  
**Function under test:** `public.get_weighbridge_transaction_report(date,date)`  
**Scope:** 19–23-Dec-2026 (full canonical pass sequence).

## Test design

The first candidate-expansion experiment appended direct Cement invoices before the original allocation. That naive approach changed 44 assignments, including existing matched passes. It is rejected.

The safer experiment preserves the current Production algorithm exactly as the first stage:
1. Run the current four phases unchanged, including canonical pass ordering, recursive combinations up to five invoices, invoice-use tracking, and truck-only review fallback.
2. Only after the baseline result has been populated, append eligible direct Cement invoice candidates that are not already represented in invoiced `report_saved_lines`, are not cancelled, have positive quantity, and have a nonblank vehicle.
3. Keep the original `wb_txn_used` set intact.
4. Re-run the same four allocation phases only for rows whose baseline result is still `NO MATCH`.
5. Preserve phase 4 as `TRUCK ONLY - REVIEW`; do not count it as a quantity match.

This is a test-only copy of the exact current function with the second-stage block appended. It runs in a single rolled-back Production transaction. Reproducible SQL is in [the regression harness](20261222_weighbridge_direct_cement_full_allocation_regression.sql).

## 19–23-Dec results

| Measure | Current Production baseline | Two-stage test |
|---|---:|---:|
| Report rows | 377 | 377 |
| Quantity matches | 356 | 371 |
| Baseline NO MATCH rows | 18 | — |
| Newly resolved baseline NO MATCH rows | — | 15 |
| Remaining NO MATCH rows | — | 3 |
| Previously matched or review rows whose full JSON payload changed | — | **0** |
| Duplicate invoice allocations | — | **0** |
| Cancelled invoice allocations | — | **0** |

The 15 newly resolved passes comprise 13 phase-1/2 quantity matches within the existing ±1-day window and 2 phase-3 truck-plus-quantity fallback matches using the existing relaxed date behavior. No tolerance or five-invoice cap was changed. Twenty direct invoice rows were allocated across the 15 newly resolved passes; some matches use two invoices. No invoice was allocated more than once.

The three remaining NO MATCH passes are 22-Dec passes 602145, 602146, and 602148. They carry material CLN and weigh type Cement; the report reason is no dispatch record for the same truck within ±1 day. They remain unmatched rather than being forced to a different vehicle or product.

## 20–22-Dec two-stage replay

The same committed two-stage harness was re-run for 20–22-Dec by changing only the two date literals. It returned 333 rows and 327 quantity matches versus the baseline 333 rows and 315 quantity matches. Of 15 baseline NO MATCH rows, 12 resolved and 3 remained unmatched. Previously matched/review payload changes: 0. Duplicate invoice allocations: 0. Cancelled invoice allocations: 0.

## Conclusion and limits

The two-stage pattern avoids the regression caused by inserting new candidates into the original ranking pool. It is a promising implementation design, not authorization to modify Production. Before any application, test the exact second-stage patch against additional date cohorts, include explicit tests for cancellation normalization and source overlap, confirm all direct invoice product mappings, and review the three residual unmatched passes.

**Approval boundary:** No Production RPC, schema, grants, RLS, business data, portal, APK, scheduler, or traffic routing was changed. A separate explicit approval is required before any Production RPC modification/application.


## Direct-candidate source quality cross-check

A separate read-only cohort check for 18–24-Dec found 168 Cement invoices absent from invoiced `report_saved_lines` by normalized invoice number. All 168 had nonblank invoice numbers, vehicles, product codes, and positive quantities. Product-code counts were OPC53B 60, OPC53H 47, PPCB 6, PPCH 53, and PPCSUPERL 2. No exact or normalized cancellation-table match was found among these 168 rows. This supports the tested product-group mapping for this cohort; it does not establish historical mapping semantics for all periods.
