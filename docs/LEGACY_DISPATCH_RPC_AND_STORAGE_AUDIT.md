# Live Legacy Dispatch RPC and Storage Audit

**Reviewed:** 10 December 2026  
**Project:** `arimgpcocnbuumwfxkmp`  
**Portal branch:** `feature/legacy-dispatch-weighbridge-rebuild`  
**Method:** Read-only Supabase metadata, table definition and function-definition inspection. No data rows were changed.

## Executive result

The current legacy RPCs enforce uploader/admin checks, but they write to narrow legacy tables rather than retaining the complete agreed source workbooks. They are therefore not suitable as the V1 source-of-record ingestion path.

## 1. Cement Dispatch

### Live table: `private.cement_dispatch_details`

- 121,398 rows at inspection.
- Primary key: `invoice_no`.
- Stored business fields include invoice/date/product/qty, amount, OA, packslip, sales channel, transporter, warehouse, district/state, customer, vehicle and a limited set of tax values.
- It does not contain the complete agreed Cement workbook field set. Missing source attributes include bill-to state code, HSN, own region, GST registrations, party region/GST, individual tax-rate columns (14%, 9%, 2.5%, 28%, 18%, 5%) and any additional source-only fields not represented by this schema.

### RPC: `public.save_cement_dispatch_details(jsonb)`

- SECURITY DEFINER, owner postgres; EXECUTE granted to authenticated and service_role (not anon in the inspected ACL).
- Explicitly checks active profile role in admin/dispatch_uploader/uploader.
- Accepts 1–500 rows.
- Inserts only its declared JSON fields into the narrow legacy table.
- Conflict target is invoice number; corrected uploads update existing invoice rows.
- Quantity is overwritten by the incoming value; several descriptive fields preserve old values when the incoming value is blank.
- It does not retain the raw JSON/source row or unrecognized columns.

**Conclusion:** the current Cement component + RPC path is a legacy summary write, not a complete V1 source archive. Do not extend it by silently dropping additional fields.

## 2. Scrap Sales

### Live table: `private.scrap_sales`

- 371 rows at inspection.
- Primary key: `line_key`.
- Stores the current 19 business attributes mapped by the portal (invoice/date/item/customer/vehicle/destination/mandal/district/state/channel/warehouse/quantity/tax values).
- It does not retain the original raw source row, source workbook/sheet/row identity, or import-batch audit in this table.

### RPC: `public.save_scrap_sales(jsonb)`

- SECURITY DEFINER, owner postgres; EXECUTE granted to authenticated and service_role (not anon in the inspected ACL).
- Calls `private.is_admin()` before accepting the upload.
- Accepts 1–500 lines.
- Upserts by `line_key`, replacing the stored business fields on conflict.
- The portal's candidate key is normalized invoice number + item code. The live table key is only the supplied line_key; database uniqueness does not independently enforce the agreed normalized composite identity.

**Conclusion:** preserve the existing legacy path, but V1 needs explicit identity validation, source-row audit and a distinct invoice-level financial aggregation so invoice Totalvalue is not multiplied by item count.

## 3. Cancelled Invoices

### Live table: `private.cancelled_dispatch_invoices`

- 100 rows at inspection.
- Primary key: `invoice_no`.
- Stores only invoice number, invoice date, invoice type, uploaded timestamp and uploader.
- It is a current-state record per invoice, not an append-only event/history table.

### RPC: `public.save_cancelled_dispatch_invoices(jsonb)`

- SECURITY DEFINER, owner postgres; EXECUTE granted to authenticated and service_role (not anon in the inspected ACL).
- Calls `private.is_admin()`.
- Accepts 1–1,000 rows.
- Upserts by normalized invoice number.
- Its returned matched/unmatched count is calculated against `private.report_saved_lines` joined to Cement details. It does not establish a separate Clinker match count in this function.

**Conclusion:** V1 cancellation handling must be dataset-aware in its reporting joins and retain the cancellation event/source history. Keep the existing cancellation RPC unchanged until V1 is ready.

## 4. Access and RLS observations

- The inspected legacy private tables have RLS disabled, but direct table privileges for anon and authenticated were false in the current database role checks. This is different from saying those private tables are currently reachable through PostgREST.
- Supabase's table inspection also returned a critical RLS-disabled advisory for the private legacy tables. Treat this as a hardening item; do not blindly enable RLS without reviewing the RPC/function owner access and existing application dependencies.
- Separately, `public.pp_auto_packer_cleaning_adjustments` has RLS disabled and the live privilege check returned anon/authenticated SELECT and INSERT privileges. Earlier audit evidence also found UPDATE/DELETE privileges. This public table is a confirmed higher-priority exposure concern.
- Do not apply generic RLS remediation automatically. The Packer Cleaning recompute functions must retain their required trigger/helper access, and the UI currently depends on the surrounding running-hours/stoppage workflow. A targeted access plan and regression tests are required before changing grants or policies.
- The Data API exposed-schema setting was not returned by the multi-statement metadata result, so this audit does not claim to have verified the exact PostgREST schema exposure configuration.

## 5. V1 implications

| Dataset | Legacy storage capability | V1 requirement |
|---|---|---|
| Cement | Narrow invoice summary; one row per invoice | Full source JSON/columns, enrichment provenance, import audit, invoice-level idempotency |
| Clinker | Separate table has invoice/date/shipped-date and selected source attributes | Retain all 22 source fields; InvoiceDate is report date; Shippeddate stays separate |
| Scrap | Selected 19 fields; line_key primary key | Raw source retention, validated line identity, invoice-level totals counted once |
| Cement/Clinker cancellation | One current cancellation row per invoice; match counter checks legacy Cement source | Append-only cancellation history; invoice-number-only exclusion from both datasets |
| Trade/Non-Trade enrichment | No dedicated V1 persisted enrichment store identified in this audit | Retain supplementary fields and source provenance without adding Qty |

## Non-actions

- Read-only inspection only; no INSERT, UPDATE, DELETE, DDL, grants, policies, RPC changes or migration execution.
- No historical import or backfill.
- No new portal code behavior changed and no deployment performed.
- Old portal, APK and production data were not intentionally modified.
