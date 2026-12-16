# Cancelled invoice upload readiness audit — 16 December 2026

## Scope
- Feature branch: `feature/legacy-dispatch-weighbridge-rebuild`
- Supabase project: staging `tcyhmoazqycmvuuvkolh`
- Production and the old portal were not modified.
- No real cancellation records were added or changed during verification.

## Finding
The existing `CancelledInvoicesUpload.jsx` parsed the ReversedInvoice workbook and showed a preview, but explicitly disabled database submission. The existing cancellation register had 100 rows and no normalized duplicate invoice keys. It had no dedicated public RPC, and direct table DML was not granted to application roles.

## Implemented
Migration: `supabase/migrations/20261216200000_enable_admin_cancelled_invoice_import.sql`

- Adds a unique normalized invoice key index to prevent duplicate cancellation references.
- Adds `public.save_cancelled_dispatch_invoices(jsonb)`.
- Requires an active `admin` profile in the database function; the UI's admin-only check is not the security boundary.
- Validates an array of 1–10,000 rows, nonblank invoice numbers, valid invoice dates, and duplicate normalized invoice keys before writing.
- Inserts new cancellation references and refreshes date/type/uploader metadata for an already registered invoice in the same transaction.
- Grants execute to authenticated; revokes public/anon execution.
- Existing private-table direct DML grants remain unchanged.

Frontend: `starter/andhra-cements-portal/src/CancelledInvoicesUpload.jsx`
- Adds a Save Cancelled Invoices to Cloud action.
- Sends only valid, nonduplicate workbook rows.
- Shows success/failure from the RPC and refreshes the report after a successful save.
- Still hides the upload component for non-admin users.

## Staging verification
- Migration applied successfully.
- Function exists and normalized unique index exists.
- RPC privilege check shows authenticated execute.
- Admin-path transaction test returned success for one synthetic row and was explicitly rolled back.
- Non-admin uploader-path test was rejected by the database function.
- Cancellation register remained at 100 rows after both rollback tests.
- GitHub Actions run 49727469492 passed.
- Vercel deployment for frontend commit `76500619100ddac4ff1d3c8ea2de748a97a6f7b9` reached READY:
  https://commercial-reports-andhra-cements-staging-2v4a1mn1o.vercel.app

## Remaining live acceptance
A real ReversedInvoice workbook has not yet been uploaded through the browser. The actual admin browser login and PIN session are still blocked pending first-password-change and PIN enrollment. Do not use the uploader account to test cancellations; the database correctly rejects non-admin roles.

## Status
Cancellation upload code and staging API are implemented and build-verified. Browser acceptance with an authorized administrator remains outstanding. Portal is not yet cleared for operations.
