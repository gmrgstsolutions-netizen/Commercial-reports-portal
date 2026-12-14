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
- The existing Cement and Clinker helper RPC signatures were checked in staging:
  - `save_cement_dispatch_import(p_file jsonb, p_rows jsonb) returns jsonb`
  - `save_clinker_dispatch_import(p_file jsonb, p_rows jsonb) returns jsonb`
- The two new migrations are **not applied** to staging yet:
  - `20261214090000_dispatch_packslip_trade_source_storage.sql`
  - `20261214100000_atomic_combined_dispatch_import.sql`
- No staging data was changed during this checkpoint. Production remains read-only and untouched.
- Latest observed Vercel preview deployment is queued, not yet confirmed ready. Do not treat it as accepted or operational until build and staging acceptance tests pass.

## Required next validation before staging migration

1. Review the final SQL files end-to-end against actual staging schema, helper behavior and privileges.
2. Apply the additive source-storage migration to staging only.
3. Apply the combined RPC migration to staging only.
4. Test each dataset alone, every supported combination, invoice matching, duplicates, malformed/missing/out-of-window dates, exact re-upload, and forced rollback.
5. Confirm Packslip snapshot replacement retains immutable source archives and is isolated from weighbridge tables.
6. Confirm a failed selected file leaves no writes from any other selected file.
7. Confirm the Vercel build is READY and exercise the preview with the test uploader account before requesting acceptance.

No production deployment or production database write is authorized by this checkpoint.
