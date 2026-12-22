# Cement invoice vs saved-line upload-path audit

**Date:** 22-Dec-2026  
**Environment:** Production read-only transaction.  
**Project:** `arimgpcocnbuumwfxkmp`  
**Status:** Database path traced; client/helper call sequence not yet verified.

## Production function-path findings

The live Production SQL definitions establish two separate write paths:

1. `public.save_cement_dispatch_details(p_rows)` validates uploader/admin access and upserts rows into `private.cement_dispatch_details` using `invoice_no` as the conflict key. Its definition does **not** insert into `private.report_saved_lines` or `private.report_import_lines`.
2. `public.stage_report_lines(p_import_id,p_lines)` writes to `private.report_import_lines`. It validates uploader/admin access, import ownership, dates and line shape; duplicate `(import_id,line_key)` staging rows are ignored.
3. `public.commit_report_lines(p_import_id,p_expected_count)` checks the exact staged count, then updates/inserts `private.report_saved_lines` and deletes the staged rows. It is a separate RPC call from `save_cement_dispatch_details`.

Therefore a successful Cement invoice-detail upsert does not, by itself, guarantee that the same invoice becomes a `report_saved_lines` candidate. The Weighbridge report currently builds its invoice candidates from `report_saved_lines` and Clinker invoice sources; this explains why direct Cement invoice details can exist while remaining absent from its saved-line candidate pool.

## Fresh Production cohort observation

A fresh read-only query for Cement invoices dated 19–23-Dec-2026 found:
- **57** eligible invoice rows with positive quantity and nonblank vehicle, absent from invoiced `report_saved_lines` by normalized invoice reference.
- **0** matched an existing saved line by `line_key`.
- **0** were present in `private.report_import_lines` at the time of the check; the table had zero current rows.
- **0** had blank `line_key`; the inspected examples use invoice/product line keys such as `ACDP26042537|OPC53B`.
- No duplicate Cement `line_key` was found within this missing cohort.

The database query can establish the split write-path and missing saved-line coverage. It cannot establish which client initiated each RPC, whether the helper called both RPCs, or whether a staging/commit failure occurred, because the authoritative v4.14 helper source is not present in the accessible GitHub repository.

## Required next source verification

Obtain or inspect the exact `Commercial-Reports-Dispatch-Import-Helper-v4.14-PRODUCTION` source and trace:
- whether Cement invoice detail upload calls `save_cement_dispatch_details`;
- whether it also builds/stages matching report-line records through `stage_report_lines`;
- whether it calls `commit_report_lines` with the exact staged row count;
- whether any validation/exception path allows the Cement upsert to commit while the saved-line staging/commit is skipped or rolled back;
- whether the Trade/Non-Trade one-to-one validation is performed before either RPC or between the two write paths.

Do not patch the helper or Production functions based on inference. If the helper intentionally uploads only Cement detail rows, the two-stage Weighbridge candidate fallback remains a separate possible solution; if the helper is supposed to commit report lines, fix the confirmed client sequence rather than duplicating or backfilling records in the database.

## Approval and safety boundary

No Production business data was modified, no function/schema/grant/RLS change was applied, and no portal/APK/scheduler/traffic change was made. The local v4.14 helper was not available in this repository, and no older helper version was substituted.


## Clinker cross-source check

For the same 18–24-Dec dispatch cohort, `cement_dispatch_details` contained no CLN/CLINKER product rows, no normalized invoice-number overlap with `clinker_dispatch_invoices`, and no active Clinker source-file period. The inspected Cement product codes were OPC53B, OPC53H, PPCB, PPCH, PPCL, and PPCSUPERL. This reduces cross-source collision risk for this specific test cohort only.
