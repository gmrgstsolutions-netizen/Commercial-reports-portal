# Dispatch v1 storage review — draft only

**Status:** Design review only. No Supabase schema, data, functions, permissions, or production portal were changed.

## Verified live profile model

Read-only inspection of `public.profiles` confirms these columns:

- `id uuid`
- `email text`
- `full_name text`
- `role text`
- `is_active boolean`
- `created_at timestamptz`
- `must_change_password boolean`

Current role distribution at review time:

- `admin`: 1 active profile
- `uploader`: 1 active profile
- `viewer`: 4 active and 2 inactive profiles

There are no current `dispatch_uploader` profiles. Therefore, the Cement draft's role predicate should not include a made-up `dispatch_uploader` role; use the existing `admin` and `uploader` roles unless the user approves a separately managed role migration.

## Security review of the Cement draft

The existing Cement and cancellation save RPCs are `SECURITY DEFINER` functions owned by `postgres`, with execute permission granted to `authenticated` and `service_role`. This is a description of current state, not an endorsement to copy the pattern.

The draft `public.save_cement_dispatch_reconciliation_v1(jsonb)` is **not approved for application**. A public-schema `SECURITY DEFINER` endpoint increases the impact of any authorization or search-path mistake. Before a production-ready contract is written:

1. Prefer a non-exposed `private` implementation function with explicit `auth.uid()` and active-profile role checks.
2. If a public RPC wrapper is required for PostgREST, make the wrapper `SECURITY INVOKER`, restrict its execute ACL to `authenticated`, and validate that its call path to the private implementation cannot be used to bypass authorization.
3. Keep the private table inaccessible directly; do not grant table DML to browser roles.
4. Pin `search_path`, schema-qualify objects, and verify exact function ownership and ACLs.
5. Test admin, uploader, viewer, inactive profile, and unauthenticated behavior before enabling uploads.
6. Run Supabase security advisors after any approved migration.

The profile role check in the original draft also needs to be changed from `admin, dispatch_uploader, uploader` to the verified roles `admin, uploader`.

## Cement + Trade/Non-Trade storage invariants

The additive v1 design must preserve:

- Cement Dispatch as the authoritative row and quantity source.
- Invoice number as the matching key (trimmed and case-normalized for matching).
- Cement values always win; Trade/Non-Trade may fill only blank Cement fields.
- All Trade/Non-Trade-only columns retained in the consolidated source.
- Cement quantity counted once; no addition of the supplementary quantity.
- Original Cement and Trade/Non-Trade payloads retained separately for audit.
- One consolidated record per invoice, with corrected re-upload updating that invoice.
- Cancelled invoice exclusion applied by invoice number without altering the original source payloads.

## Clinker data contract — separate dataset

The existing `private.clinker_dispatch_invoices` table already has separate `invoice_date` and `dispatch_date` columns. The current portal upload component maps workbook `Shippeddate` to `dispatch_date` and stores `InvoiceDate` separately. The user-approved reporting rule is that **InvoiceDate is the report date**; Shippeddate must remain separately available as the shipment date.

A new versioned Clinker contract should therefore:

- Preserve the full source row, including InvoiceDate and Shippeddate.
- Use InvoiceDate as the canonical reporting date for OD/MTD/YTD.
- Retain Shippeddate as a separate source field; never silently substitute it for InvoiceDate in reports.
- Keep Clinker separate from Cement, even when invoice numbers overlap.
- Use invoice number for cancellation matching; a cancellation with the same invoice number must suppress the corresponding Clinker record.
- Preserve MT quantity precision and all source columns: Invoicetype, CompanyCode, OrderNo, InvoiceNo, InvoiceDate, ItemCode, Qty, psh_vehicleno, psh_carriercode, Warehouse, OU, Destinationname, Mandalname, Districtname, StateName, Shippeddate, destination, Mandalcode, Districtcode, Statecode, Customercode, Customername.
- Support append, duplicate skipping, and corrected re-upload updates without changing existing Clinker RPCs or report functions.

## Release boundary

This is a documentation-only review on `feature/legacy-dispatch-weighbridge-rebuild`. Do not apply SQL or enable database upload until the private-function/public-wrapper security model, source payload shape, date conversions, cancellation behavior, and report queries have been reviewed and tested. The old portal and its data remain out of scope.
