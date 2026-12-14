# Combined Dispatch Upload — implementation checkpoint (14-Dec-2026)

## Implemented on the feature branch

- Added `starter/andhra-cements-portal/src/CombinedDispatchUpload.jsx`.
- Connected it to the Dispatch Uploads workspace in `src/main.jsx` as **Upload Dispatch Reports**.
- Removed the old individual Cement, Clinker and Cement + Trade/Non-Trade choices from the dispatch upload dropdown. Admin-only Cancelled Invoices remains separate.
- The new workspace accepts any selected combination of:
  - Cement Dispatch
  - Clinker Dispatch
  - Under Loading / Packslip Details
  - Trade / Non-Trade
- It previews and validates selected workbooks together and calls `save_combined_dispatch_import` once with a single `p_batch` payload.
- The preview enforces the established full Clinker source-header contract and the supplied 15-column Packslip Details contract.
- Cement remains authoritative; supplementary Trade/Non-Trade fields are only passed as blank-field supplements by the database function. No supplementary Qty is added.
- Packslip Details uses its own private source archive/current snapshot and does not write to Weighbridge Pending / Outside Gate tables.
- Preview/read-only mode disables Save to Cloud.

## SQL hardening completed in source

Updated `supabase/migrations/20261214100000_atomic_combined_dispatch_import.sql`:
- Iterates selected datasets by explicit key so date validation cannot confuse two datasets with identical JSON payloads.
- Requires a non-null valid dataset date for every Cement, Clinker, Packslip Details and Trade/Non-Trade row. Invalid date strings fail the PostgreSQL date cast.
- Applies the India-local today-to-previous-three-days restriction to every selected dataset for non-admin uploaders.
- Normalizes invoice and Packslip identity by trimming, removing non-breaking spaces and collapsing all whitespace before duplicate/match checks.
- Retains the single-transaction RPC boundary; any later writer error aborts all writes in the call.

## Staging state and deployment

- Supabase staging project: `tcyhmoazqycmvuuvkolh`.
- Applied to staging only:
  - `20261214090000_dispatch_packslip_trade_source_storage.sql`
  - `20261214100000_atomic_combined_dispatch_import.sql`
  - `20261214120000_align_dispatch_invoice_key_normalization.sql` (corrective migration; matches existing invoice-key behavior: replace NBSP, trim outer whitespace, uppercase, preserve punctuation and internal spaces).
  - `20261214130000_latest_packslip_under_loading_report.sql` (Under Loading report now reads the latest Packslip Details snapshot when present; excludes Invoiced/Cancelled rows and Packslips already found in completed Cement/Clinker source; retains legacy report fallback until the first Packslip Details snapshot).
- Verified helper signatures:
  - `save_cement_dispatch_import(p_file jsonb, p_rows jsonb) returns jsonb`
  - `save_clinker_dispatch_import(p_file jsonb, p_rows jsonb) returns jsonb`
- Synthetic combined RPC dry-run selected all four datasets in one call. Cement, Clinker, Packslip Details and Trade/Non-Trade all returned success. The test transaction was rolled back; subsequent checks found zero test records in operational/source tables.
- Exact Packslip workbook re-upload returned `duplicate_file=true` without duplicate rows. A different Packslip workbook archived a second immutable source file and replaced the current snapshot with only the newer workbook. The test transaction was rolled back and follow-up checks confirmed zero test archive/snapshot rows remained.
- Tested the updated Under Loading report using a synthetic Packslip snapshot: it returned only the eligible Allocated row, excluded the row already matched by a completed Cement invoice and excluded the Invoiced row. The transaction was rolled back; all test records were verified absent.
- Forced a later Trade/Non-Trade source-row primary-key failure after Packslip archive and snapshot writes began. The function call rolled back completely; zero Packslip archive rows, snapshot rows or Trade archive rows remained.
- Malformed, missing and out-of-window Packslip dates were rejected for the non-admin uploader role.
- Verified NBSP invoice matching against the established `normalizeInvoiceKey` rule: NBSP and ordinary space normalize to the same invoice key; ordinary internal spaces and punctuation are preserved. Client preview and server-side matching now use the same rule.
- Combined uploader preview now displays reporting date range, product list, Cement+Clinker dispatch row count, Packslip row count, and Trade/Non-Trade date/item/Qty difference counts; Cement remains authoritative.
- Verified RPC privileges: authenticated can execute; anon and service_role cannot.
- Newly created Packslip and Trade tables remain empty after dry-run tests. No staging business data was changed.
- Latest Vercel preview build is READY for commit `495d7efd95b47024dce7d1b8c9c81c21b2249c0d` at `https://commercial-reports-andhra-cements-staging-exnekte17.vercel.app`. It includes the unified uploader, the latest Packslip report integration and the UI feedback fixes.
- Production remains read-only and untouched.

## Current remaining validation

1. Confirm latest preview build is READY after the invoice-key correction.
2. Sign in to the preview with the staging uploader account and test the real Excel files for Cement, Clinker, Packslip Details and Trade/Non-Trade.
3. Test supported file combinations, exact re-upload idempotency, duplicate invoices/Packslips, and source-header variants.
4. Verify saved operational/report data and Packslip snapshot against real uploaded source files.
5. Confirm the 30-minute upload cadence is not interrupted.
6. Obtain user acceptance before any production release.

No production deployment or production database write is authorized by this checkpoint.

