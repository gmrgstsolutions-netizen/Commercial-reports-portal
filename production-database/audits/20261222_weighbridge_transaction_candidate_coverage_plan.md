# Weighbridge transaction candidate-source coverage plan

**Date:** 22-Dec-2026  
**Status:** Read-only investigation; no live RPC change authorized by this document.  
**Production project:** `arimgpcocnbuumwfxkmp`

## Finding

The current `public.get_weighbridge_transaction_report(date,date)` builds its primary candidate set from `private.report_saved_lines` (`kind='invoiced'`). It LEFT JOINs `private.cement_dispatch_details` only to enrich an existing saved line by `line_key`; it does not independently add Cement Dispatch rows to the candidate set. Clinker Dispatch invoices are added from `private.clinker_dispatch_invoices`.

The read-only 22-Dec investigation found 21 unmatched Weighbridge passes. Seventeen had nearby non-cancelled Cement Dispatch detail rows for the same normalized vehicle (26 invoice records in total), but none of those invoices appeared in `report_saved_lines` by `line_key` or invoice reference. This is evidence of a possible candidate-source coverage gap, not proof that any particular pass should be quantity-matched.

## Additional Production source audit (22-Dec-2026)

- `private.cement_dispatch_details` has a primary key on `invoice_no`. Its `line_key` is indexed but has no unique constraint. A corrected full-table aggregate found 123,372 rows, 123,372 distinct invoice numbers, 123,272 distinct nonblank line keys, and **100 null/blank line-key rows**. A grouped duplicate check found **zero duplicate nonblank line-key groups** and zero duplicate invoice-number groups. The earlier interpretation of the 99-count difference as duplicate-key excess was incorrect: `COUNT(DISTINCT line_key)` excluded NULL and treated the blank string separately. Do not describe this as observed duplicate line-key collisions.
- The table has 123,372 distinct invoice numbers, with no repeated invoice-number groups. The 100 null/blank-line-key rows all have blank `vehicle_no`, are already represented in `report_saved_lines` by normalized invoice number, and are not independently usable for truck-based matching. All have a populated invoice number, date, product code, and positive quantity. The 19–23-Dec missing-from-saved-lines candidate cohort has no null/blank line keys. The source schema exposes one row per invoice number; this supports invoice-level candidate semantics for the inspected cohort, subject to validating the import contract and historical exceptions.
- Across 19–23-Dec, 53 Cement invoice rows were absent from `report_saved_lines` by normalized invoice reference. All 53 had nonblank vehicles, valid positive quantities and dispatch dates, and none matched the cancellation table.
- Those 53 direct candidates generated 62 same-normalized-vehicle / same-product-group / ±1-day candidate-pass pairs across the inspected Weighbridge cohort, involving 40 distinct passes and 50 distinct direct invoices. Eighteen candidate pairs were within the existing 1% single-invoice quantity tolerance.
- On 22-Dec specifically, a focused read-only pair check surfaced nine direct Cement invoice/pass pairs within the existing 1% tolerance. These are candidate pairs only: they have not been checked against the function's full canonical-pass ordering, competing saved-line candidates, or one-invoice-one-pass allocation. They must not be reported as nine confirmed new matches.
- The 19–23-Dec cohort had no blank vehicle, null dispatch date, nonpositive quantity, or cancelled rows among the 53 missing invoice candidates.
- The current table has supporting indexes on `line_key` and a unique primary-key index on `invoice_no`; `line_key` is nullable and has no unique constraint. The full-table grouped check found no duplicate nonblank line-key values.

These results strengthen the case for a direct Cement invoice candidate source, but they do not establish a safe implementation by themselves. Full allocation simulation remains mandatory.

## Required source audit before implementation

1. Confirm the ERP import contract for `cement_dispatch_details` and whether any historical rows violate the one-row-per-invoice pattern observed in the current schema.
2. The 100 null/blank `line_key` rows have been profiled: all have blank vehicles and are already represented in saved lines by invoice number, so they do not explain the current truck-match gap. Keep invoice number as the direct candidate allocation identity.
3. Compare direct Cement Dispatch rows against `report_saved_lines` by normalized invoice number and line key, quantifying exact overlap, missing rows, duplicate invoice identities, and null/blank vehicle/product/date values. Avoid broad full-table correlated scans that time out; use bounded date cohorts and indexed joins.
4. Confirm cancellation matching semantics against `private.cancelled_dispatch_invoices` (including case/whitespace normalization) and exclude cancelled invoices before candidate ranking.
5. Confirm that existing clinker source-file period exclusion remains unchanged; do not create Cement/Clinker cross-source duplicates.

## Safe candidate-source design constraints

- Preserve the existing saved-line candidates and existing Clinker Dispatch candidates.
- Add direct Cement Dispatch candidates only after the source audit establishes the correct invoice-level identity and quantity semantics.
- Anti-join direct Cement candidates against already represented saved-line invoices using normalized invoice number; do not rely on `line_key` alone because it is nullable and has no unique constraint.
- Use one stable `invoice_key` per allocatable invoice so `wb_txn_used` prevents assigning the same invoice to multiple Weighbridge passes, regardless of which source supplied it.
- Preserve normalized vehicle matching, Cement-versus-Clinker product grouping, date windows, the below-1% quantity tolerance, the maximum five-invoice combination, and the existing phase ordering.
- Preserve cancellation exclusion and the existing one-invoice-one-pass allocation. Do not weaken the quantity rule to force a match.
- Phase 4 truck-only associations must remain explicitly `TRUCK ONLY - REVIEW`; they are not quantity matches and must never increment `quantity_matched_count`.
- Include source provenance in internal diagnostics or result metadata if it can be added without changing the established report contract. Do not expose a new UI field without separate portal-source verification.

## Required regression matrix before any Production application

- Existing saved-line matches remain byte-for-byte equivalent for representative dates.
- Existing Clinker invoice matches remain equivalent, including source-file period exclusion.
- Direct Cement invoice absent from saved lines can match only when vehicle, product group, date window, and quantity tolerance all agree.
- A direct Cement invoice already represented by a saved line is included once, not twice.
- One invoice cannot be allocated to two Weighbridge passes.
- Multiple detail rows for one invoice cannot inflate invoice quantity or create multiple allocatable identities.
- Null/blank `line_key` values do not prevent a valid invoice-number-based candidate from being considered.
- Cancelled direct Cement invoices are excluded.
- Same vehicle but wrong product group is not matched.
- Same vehicle/product but outside the allowed date window is not matched in strict phases.
- Quantity outside the 1% tolerance is not promoted to a quantity match.
- Five-invoice combination limit and deterministic tie-breaking remain stable.
- Truck-only fallback remains review-only and does not count as a quantity match.
- Duplicate Weighbridge canonicalization and duplicate count remain unchanged.
- Viewer permission, date-range guard, active-profile guard, and existing public RPC ACLs remain unchanged.
- Re-run the 20–22-Dec baseline: completed, pending, product summary, outside-gate, raw-material, and transaction outputs. Explain every changed match and confirm no invoice/pass is double-allocated.

## Approval boundary

This plan authorizes no Production database action. A separate explicit approval is required before modifying or applying `get_weighbridge_transaction_report` to Production. No business rows, schema, portal, APK, scheduled task, or traffic routing are changed by this investigation.
