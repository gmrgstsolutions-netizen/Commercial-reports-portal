# Clinker v1 storage and reporting contract — draft only

**Status:** Design specification only. Do not apply SQL or change current upload/report behavior until separately approved. This document is for the new Commercial Reports portal feature branch; the legacy portal and existing Supabase objects remain untouched.

## 1. Authoritative source fields

The source workbook is the Clinker Invoice Wise GST Details file. Preserve all source columns in each stored record:

`Invoicetype, CompanyCode, OrderNo, InvoiceNo, InvoiceDate, ItemCode, Qty, psh_vehicleno, psh_carriercode, Warehouse, OU, Destinationname, Mandalname, Districtname, StateName, Shippeddate, destination, Mandalcode, Districtcode, Statecode, Customercode, Customername`.

Canonical mappings:

| Source field | v1 meaning |
|---|---|
| InvoiceNo | Invoice key; trim outer whitespace and uppercase for matching |
| InvoiceDate | **Canonical report date** |
| Shippeddate | Separate shipment date; not used as OD/MTD/YTD date |
| Qty | Numeric MT; preserve decimal precision |
| ItemCode | Product/material code |
| psh_vehicleno | Vehicle number |
| psh_carriercode | Transporter code |
| Customername / Customercode | Customer labels and code |
| StateName / Districtname / Mandalname / Destinationname | Geographic dimensions |
| Remaining columns | Retain without loss in raw source payload |

Dates should be normalized from Excel serial dates, Date objects, and DD-MM-YYYY text. Invalid or missing InvoiceDate, InvoiceNo, ItemCode, or Qty must block the entire batch preview from being submitted. Shippeddate may be blank if the source workbook legitimately lacks it; if present but malformed, show a row-level validation issue rather than silently changing the report date.

## 2. Dataset isolation and upsert behavior

Clinker remains a separate dataset from Cement. Invoice number overlap between datasets is valid and must not create cross-dataset duplicate conflicts.

Suggested additive storage shape:

- One private v1 table for normalized Clinker dimensions and indexed report fields.
- Preserve the complete original workbook row as JSONB, plus source file name and import metadata.
- Use a normalized invoice key as the unique identity for the current one-row-per-invoice source contract.
- New invoices append; repeated invoice uploads are recognized as duplicates; corrected uploads update the existing Clinker invoice record and its raw source payload.
- Preserve Qty as numeric without rounding.
- Do not modify `private.clinker_dispatch_invoices`, `save_clinker_dispatch_details`, or any existing report function.

Before finalizing the unique key, audit the workbook and existing records for multiple legitimate rows per invoice. If line-level invoices exist, the key must be invoice number + item code (and any source line identifier if supplied), not invoice number alone. The user’s currently stated source layout is one row per invoice.

## 3. Cancellation behavior

The existing cancellation register is keyed by invoice number and the user requires cancellation to apply to both Cement and Clinker. The new Clinker report query must therefore anti-join the cancellation register by normalized invoice number, without requiring invoice type to match.

If an invoice number exists in both Cement and Clinker, that cancellation suppresses both datasets. The source Clinker row remains stored for audit and can reappear only if the cancellation record is formally corrected/removed through the authorized cancellation workflow.

Do not conflate Scrap cancellations with Cement/Clinker cancellation behavior; Scrap requires its own separate cancellation design.

## 4. Reporting date and OD/MTD/YTD rules

All Clinker report calculations must use `invoice_date` (source InvoiceDate), never Shippeddate.

For a selected report date:

- OD = InvoiceDate equals selected date.
- MTD = InvoiceDate from the first calendar day of the selected month through selected date.
- YTD = InvoiceDate from 1 April of the selected financial year through selected date.
- Report UOM = MT.
- Preserve original quantity precision in detail and totals.
- Future InvoiceDate rows must not appear in reports before their date.

Clinker report dimensions required by the user:

- Product / ItemCode
- State
- District
- Transporter
- Customer
- Destination
- Date-wise detail and OD/MTD/YTD totals

Each report should return a consistent envelope with report date, financial-year start, UOM, grouped rows, totals, and enough detail for Excel export. Filters and grouping must be applied after cancelled invoices are excluded.

## 5. Existing report-path findings (read-only inspection)

The current database report functions do not provide a safe substitute for this v1 design:

- `private.clinker_customer_report_data(date)` reads quantities from `private.report_saved_lines` where product code is CLN/CLINKER. It uses the separate Clinker invoice table mainly to resolve customer names. Its matching logic compares the separate table's `dispatch_date` to the saved line report date, which is not the user's InvoiceDate rule.
- `public.get_clinker_customer_report(date)` is a SECURITY DEFINER wrapper around that legacy private function.
- The Clinker branch of `public.get_transporter_dispatch_report(date)` also reads `private.report_saved_lines`, not the separate Clinker invoice table. It does not apply the cancellation anti-join used in the Cement branch.
- `public.get_trade_non_dispatches(date)` reads non-Clinker rows from `private.report_saved_lines` and enriches them with Cement details. It is a report function, not a Trade/Non-Trade import store.

Consequently, merely uploading more rows into `private.clinker_dispatch_invoices` will not make the existing Clinker quantity reports use those rows, and must not be represented as having done so.

## 6. API and security requirements

- Keep base storage in the non-exposed `private` schema.
- Browser clients must not receive direct table SELECT/INSERT/UPDATE/DELETE grants.
- Use a narrow public RPC boundary only where required by the Supabase Data API. Prefer SECURITY INVOKER; any unavoidable SECURITY DEFINER implementation must remain in a non-exposed schema and enforce `auth.uid()`, active profile, exact role and report permission checks.
- Verified profile roles are `admin`, `uploader`, and `viewer`; do not invent a `dispatch_uploader` role.
- Upload: admin/uploader only. Reports: follow the portal's existing viewer/admin report permissions, with explicit checks for each new report key.
- Pin search_path, schema-qualify all objects, revoke default PUBLIC execute privileges, grant only intended roles, and test authenticated/unauthenticated, admin/uploader/viewer/inactive profile behavior.
- Do not rely on user-editable JWT user_metadata for authorization.
- Run Supabase security advisors and verify all grants/RLS after any separately approved migration.

## 7. Migration and acceptance sequence

1. Validate the full Clinker workbook headers, invoice uniqueness, date formats, quantity precision and row count against the source.
2. Confirm whether invoice number alone is a safe unique key for the actual historical source.
3. Review and approve the additive private table + upload function design.
4. Review and approve independent report RPCs for each requested dimension and OD/MTD/YTD.
5. Test cancellation by invoice number, including a number that exists in both Cement and Clinker.
6. Reconcile v1 detail and OD/MTD/YTD totals against source workbooks for selected historical dates.
7. Only then enable the new portal's Clinker upload/report path.

No Supabase changes or historical data writes are authorized by this draft.
