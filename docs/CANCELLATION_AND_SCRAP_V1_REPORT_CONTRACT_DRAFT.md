# Cancellation and Scrap v1 storage/reporting contract — draft only

**Status:** Design specification only. No Supabase schema, functions, permissions, imports, production data, or portal deployment were changed. This document applies only to the new feature branch.

## 1. Dataset boundaries

Keep these datasets distinct:

1. Cement dispatch (including its Trade/Non-Trade enrichment payload).
2. Clinker dispatch.
3. Under Loading operational snapshot.
4. Cement/Clinker cancelled invoice register.
5. Scrap sales.
6. Cancelled Scrap invoice register.

Under Loading is not dispatch and must never be included in Cement or Clinker dispatch totals. Scrap is not Cement/Clinker and must not share their cancellation filtering.

## 2. Cement and Clinker cancellation rules

The ReversedInvoice workbook supplies:

- InvoiceType
- Invoicedate
- Invoiceno

Required behavior:

- Normalize invoice key by trimming outer whitespace and uppercasing; preserve internal characters.
- A cancellation matches by invoice number alone. Do not require InvoiceType to match the dispatch source.
- Apply the cancellation to both Cement and Clinker.
- If the same invoice number exists in both datasets, the cancellation excludes both datasets.
- Keep the original dispatch row and source payload for audit; exclude it from active dispatch reports rather than deleting it.
- Duplicate cancellation invoice numbers are skipped during import and surfaced in the import audit.
- Preserve cancellation source fields and cancellation history. A correction/removal must be an authorized, auditable cancellation-register operation.
- A cancellation that currently matches no stored invoice should remain in the register with a visible unmatched status; do not discard it or declare it invalid merely because it is not found in the current dispatch subset.

The combined Cancelled Invoices Register export must place Cement and Clinker cancellation matches in one worksheet and include a Dataset Type column. Retain original invoice fields from the relevant dataset alongside the cancellation reference fields. Where an invoice number appears in both datasets, show both affected dataset rows.

## 3. Scrap cancellation rules

Scrap cancellation is a separate workflow and register:

- Match cancellation by normalized Invoice Number alone.
- One cancelled Scrap invoice suppresses every item row belonging to that invoice.
- Preserve original Scrap sales rows and cancellation references for audit.
- Keep the Cancelled Scrap Register separate from the Cement/Clinker Cancelled Invoices Register.
- Duplicate cancellation entries are skipped.
- Unmatched cancellation entries remain visible with an unmatched status.
- Cancellation filtering must happen before Scrap quantities and financial totals are aggregated.

## 4. Scrap source contract

The Scrap invoice workbook source columns are:

`InvNo, InvoiceDate, ItemCode, CustomerCode, CustomerName, VehicleNo, DestinationName, MandalName, DistrictName, StateName, SalesChannel, Warehosue, Quantity, BasicValue, CGST, SGST, IGST, Tax, Totalvalue`.

The source spelling `Warehosue` is accepted as supplied; a normalized presentation alias may be shown, but the raw source heading/value must be retained.

Storage and identity:

- Keep the complete original source row for audit.
- Invoice date is the canonical Scrap report date.
- Keep Scrap as its own dataset, not mixed into Cement or Clinker.
- Scrap invoices may contain multiple material rows. Current duplicate identity is normalized Invoice Number + ItemCode; a repeated key is treated as a corrected re-upload and updates that line rather than adding a duplicate.
- Before finalizing a unique constraint, audit for repeated Invoice Number + ItemCode combinations that may be legitimate separate source lines. If present, use a stable source line identifier or an explicitly approved composite key; do not silently collapse legitimate rows.
- Preserve original Quantity precision.
- Do not infer or assign UOM. Material UOM varies and the user will provide mappings later, item by item.
- Invoice-level Totalvalue must be counted once per invoice in invoice-level totals, even where an invoice has multiple item rows. Retain the source Totalvalue on its original rows for traceability; derive invoice totals deterministically without summing repeated copies.

## 5. Scrap reports

Required report families:

- Date-wise
- Item-wise
- Customer-wise
- State-wise and district-wise
- Sales-channel-wise
- Invoice-wise
- OD / MTD / YTD summaries

Financial measures:

- Basic Value
- CGST
- SGST
- IGST
- Total GST/Tax
- Total Invoice Value

Rules:

- OD = InvoiceDate equals selected report date.
- MTD = first calendar day of selected month through selected report date.
- YTD = 1 April of selected financial year through selected report date.
- Cancelled Scrap invoices are excluded before grouping.
- Item quantities must remain separated by ItemCode. Do not add together unlike materials or display a combined physical quantity until UOM mappings and compatible units are explicitly established.
- Financial totals should be calculated at the correct grain: line-level Basic Value/GST components from source rows; invoice-level Totalvalue counted once per invoice.
- Preserve blank customer/geography values in totals and show them as blank or “Unspecified”; do not drop those rows.
- Preserve original item codes and source text. Any product/material display label is presentation-only.

## 6. Report response and filtering contract

New report endpoints should use explicit, versioned names and return a consistent envelope containing:

- report key and dataset
- selected report date or date range
- financial-year start where applicable
- UOM policy (Scrap quantity UOM remains “not mapped” until user provides item mappings)
- grouped rows
- summary totals
- cancellation exclusion count
- stable source row/invoice identifiers for detail and export

Every report query must filter cancellations before grouping or summing. Joins to mappings or master data must not multiply invoice-line or invoice-level financial values. Invoice-level totals must be reduced to one row per invoice before joining to line-level dimensions.

## 7. Security and implementation boundary

- Store new v1 data and audit history in a non-exposed private schema.
- Do not grant browser roles direct table DML.
- Upload actions require active admin/uploader profile checks; report actions must follow the portal's explicit viewer/admin report permissions.
- Do not rely on user-editable JWT metadata for authorization.
- Prefer SECURITY INVOKER RPCs. Any unavoidable SECURITY DEFINER implementation must remain private, pin search_path, schema-qualify objects, validate auth.uid() and active profile/role, and expose only a narrow authorized wrapper.
- Revoke default PUBLIC execute and grant only intended roles.
- Do not modify existing Scrap, cancellation, Cement, Clinker or legacy report RPCs as part of this draft.
- Historical imports require a separate reconciliation and approval step.

## 8. Acceptance tests

Before release, verify:

1. One cancellation invoice number excludes matching Cement and Clinker rows, including when the number exists in both.
2. InvoiceType mismatch does not prevent cancellation.
3. Original dispatch source rows remain available in the cancellation register/audit.
4. Duplicate cancellation entries do not create duplicate register records.
5. Unmatched cancellations remain visible and auditable.
6. One Scrap cancellation excludes every item row for that invoice, but does not affect Cement/Clinker.
7. Cement/Clinker cancellation does not affect Scrap.
8. Scrap multi-item invoices retain all distinct item lines.
9. Duplicate Invoice Number + ItemCode re-uploads update the matching line without duplication, subject to the line-identity audit.
10. Scrap Totalvalue is counted once per invoice, not once per item line.
11. Scrap item quantities are not combined across different materials without approved UOM mappings.
12. OD/MTD/YTD values reconcile independently to source workbooks.
13. Blank customer/geography rows remain in totals.
14. No legacy portal or existing production RPC behavior changes.

**This is a contract draft, not authorization to apply SQL, write production data, or deploy the portal.**
