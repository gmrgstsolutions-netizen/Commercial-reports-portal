# Cement v1 reporting contract — draft only

**Status:** Reporting design only. No SQL has been applied, no report RPC has been replaced, and no existing portal or database data has been changed.

## 1. Authoritative data source

Cement v1 report calculations must read the additive Cement reconciliation dataset after the Cement + Trade/Non-Trade merge is validated and stored.

- Cement Dispatch remains the authoritative source row and Qty.
- Trade/Non-Trade is enrichment only: fill blank Cement fields and retain all supplementary fields.
- Never add Cement Qty and Trade/Non-Trade Qty together.
- Keep original Cement payload, original Trade/Non-Trade payload, and consolidated payload for audit.
- One row per invoice under the confirmed workbook structure.
- Corrected re-upload updates the existing invoice record.
- Clinker is a separate dataset and must never enter Cement totals.
- Under Loading is an operational snapshot, not dispatch, and must never enter dispatch totals.

## 2. Invoice and cancellation handling

- Normalize invoice key for matching using trim + uppercase; do not remove meaningful internal characters.
- Exclude an invoice when its normalized invoice number exists in the cancellation register.
- Cancellation applies to Cement and Clinker by invoice number alone, regardless of InvoiceType.
- If the same invoice number exists in both Cement and Clinker, cancellation excludes both.
- Preserve cancelled source rows and cancellation history for audit; do not delete historical source payloads as a side effect of report filtering.
- Distinguish cancelled Scrap invoices through the separate Scrap cancellation workflow; do not mix Scrap cancellation rows into Cement/Clinker report filters.

## 3. Date and quantity rules

- Cement report date = Cement workbook `Dispatchdate`.
- OD = dispatch date equals selected report date.
- MTD = first calendar day of selected month through selected report date.
- YTD = 1 April of the selected financial year through selected report date.
- All Cement dispatch quantities are MT; preserve workbook decimal precision.
- No rounding or inferred conversions in the source layer.
- Future dispatch dates do not appear in reports before the selected date.

## 4. Product grouping

Preserve the original ItemCode and provide these user-approved product labels:

| ItemCode | Product label |
|---|---|
| OPC53B | OPC Bulk Cement |
| PPCB | PPC Bulk Cement |
| OPC53H | OPC Bag Cement |
| PPCH | PPC Bag Cement |
| PPCL | PPC Bag Cement |

Do not collapse or rewrite the source ItemCode. The product label is a report presentation mapping only. Any new code not in this mapping should remain visible as its own unmapped code until confirmed.

## 5. Required report dimensions and measures

Cement report families should be backed by one consistent filtered invoice set and include:

- Product-wise OD / MTD / YTD
- State-wise and district-wise dispatch
- Sales-channel breakdown for DLR, DTR, GODOWN, INS, MSP
- Transporter-wise dispatch
- Customer-wise dispatch
- Destination / warehouse / OA / packslip drill-down where source fields are available
- Invoice-wise detail with source invoice number, date, customer, product, quantity, vehicle, transporter, district/state, sales channel, OA and packslip fields where populated

For State/District and sales-channel views, retain all channels. Do not discard GODOWN or rows with blank customer details. Blank customer values should remain blank/“Customer unspecified” for display, not be dropped from totals.

Dispatch Share % should be calculated only in the relevant Cement dispatch comparison report, with denominator defined as the filtered Cement dispatch total for the same report date/range. Do not include Under Loading in that denominator. Do not show Dispatch Share % in unrelated reports.

## 6. Report query architecture

A versioned report layer should expose separate authenticated report RPCs or a single tightly scoped report RPC with explicit report-key validation. The report source should be the v1 consolidated Cement dataset, not `private.report_saved_lines` or a join that can multiply invoice quantities.

Each RPC should:

1. Apply profile active/role and report permission checks.
2. Filter cancelled invoice numbers before grouping.
3. Apply the requested date bounds using the canonical Cement Dispatchdate.
4. Group the same one-row-per-invoice source set.
5. Return report date/range, FY start, UOM=MT, rows, and totals.
6. Include a stable invoice detail key for drill-down and Excel export.
7. Use deterministic ordering and preserve exact numeric values.
8. Avoid joining one-to-many master/mapping tables before quantity aggregation unless they are reduced to one deterministic row per invoice.

The report layer must not rely on existing `get_trade_non_dispatches` as an import source. Read-only inspection confirms that function reads non-Clinker rows from `private.report_saved_lines`, then enriches those rows from `private.cement_dispatch_details`; it is a legacy report function, not a Trade/Non-Trade import store.

## 7. Security and migration requirements

- Store raw and consolidated data in a non-exposed `private` schema.
- Do not grant browser roles direct table DML.
- Prefer SECURITY INVOKER report RPCs; any unavoidable SECURITY DEFINER function must be in a non-exposed schema, validate `auth.uid()`, active profile, exact role and report permission, and have a pinned search_path.
- Verified roles are `admin`, `uploader`, and `viewer`; do not add unapproved role names.
- Upload permission: admin/uploader. Report permissions: admin and viewers with the relevant report permission, following existing access conventions.
- Revoke default PUBLIC execute and grant only intended roles.
- Run security advisors and test admin/uploader/viewer/inactive/unauthenticated access before enabling.
- Do not alter existing Cement save RPCs or old portal report functions.

## 8. Reconciliation acceptance tests

Before release, compare the v1 source against the Cement and Trade/Non-Trade workbooks:

- Every source invoice matched exactly once; unmatched or duplicate invoice keys block the upload.
- Every Cement field remains unchanged where nonblank.
- Trade/Non-Trade fills only blank Cement fields.
- Every Trade/Non-Trade-only column is retained.
- Cement Qty is unchanged and never summed with Trade/Non-Trade Qty.
- OD/MTD/YTD totals match a workbook-based independent calculation.
- Cancelled invoices are excluded from active report totals and remain visible in the separate cancellation register.
- Re-uploading an unchanged file produces no duplicate invoice rows.
- Re-uploading a corrected invoice updates that invoice's stored payload and report values.
- GODOWN and blank-customer invoices remain included in quantity totals.
- Clinker, Under Loading and Scrap are excluded from Cement totals.

This document is a contract draft, not approval to apply a Supabase migration or import historical records.
