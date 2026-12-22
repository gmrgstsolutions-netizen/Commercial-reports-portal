# Weighbridge transaction candidate-source coverage plan

**Date:** 22-Dec-2026  
**Status:** Read-only investigation; no live RPC change authorized by this document.  
**Production project:** `arimgpcocnbuumwfxkmp`

## Finding

The current `public.get_weighbridge_transaction_report(date,date)` builds its primary candidate set from `private.report_saved_lines` (`kind='invoiced'`). It LEFT JOINs `private.cement_dispatch_details` only to enrich an existing saved line by `line_key`; it does not independently add Cement Dispatch rows to the candidate set. Clinker Dispatch invoices are added from `private.clinker_dispatch_invoices`.

The read-only 22-Dec investigation found 21 unmatched Weighbridge passes. Seventeen had nearby non-cancelled Cement Dispatch detail rows for the same normalized vehicle (26 invoice records in total), but none of those invoices appeared in `report_saved_lines` by `line_key` or invoice reference. This is evidence of a possible candidate-source coverage gap, not proof that any particular pass should be quantity-matched.

## Required source audit before implementation

1. Inspect the Production definition and constraints/indexes for `private.cement_dispatch_details`, including whether rows are unique by `line_key`, invoice number, or another key.
2. Establish whether multiple detail rows can represent one invoice, and whether `qty`, `dispatch_date`, `vehicle_no`, and `product_code` are invoice-level or line-level values. Never sum or collapse rows until this is proven.
3. Compare direct Cement Dispatch rows against `report_saved_lines` by `line_key` and normalized invoice number, quantifying exact overlap, missing rows, duplicate invoice identities, and null/blank vehicle/product/date values.
4. Confirm cancellation matching semantics against `private.cancelled_dispatch_invoices` (including case/whitespace normalization) and exclude cancelled invoices before candidate ranking.
5. Confirm that existing clinker source-file period exclusion remains unchanged; do not create Cement/Clinker cross-source duplicates.

## Safe candidate-source design constraints

- Preserve the existing saved-line candidates and existing Clinker Dispatch candidates.
- Add direct Cement Dispatch candidates only after the source audit establishes the correct invoice-level identity and quantity semantics.
- Anti-join direct Cement candidates against already represented saved-line identities, preferably using the proven stable line key and a separately verified normalized invoice identity. Do not rely on invoice number alone if invoice numbers can legitimately repeat.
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
