# Recovered v4.14 ERP Import Helper source audit

**Date:** 22-Dec-2026  
**Source provenance:** Previously uploaded Library files, created 21-Dec-2026 04:36:46 UTC  
**Files recovered:** `erp_import_helper.py` (30,872 bytes) and `direct_cloud_upload.py` (25,490 bytes)

## Source identity and integrity

The recovered helper is Production-configured:
- `CREDENTIAL_SERVICE = "Andhra Cements Commercial Reports ERP Helper"` (no isolated-test suffix).
- ERP URL is the Andhra Cements ERP host.
- `direct_cloud_upload.py` pins the Supabase host to `arimgpcocnbuumwfxkmp.supabase.co` and refuses non-Production project URLs.
- The UI's portal URL is `sales-dispatch-reports.gmrgstsolutions.chatgpt.site/simple-upload`.
- It imports `upload_reports` from `direct_cloud_upload.py` and defines the six ERP report workbooks.

SHA-256 of the recovered Library files:
- `erp_import_helper.py`: `2466a443dc943ecbb024b7075900e4f7e37d96924bd88c28c81945dd12767183`
- `direct_cloud_upload.py`: `72bdef15653ae8927435a40d09ab35b896018ae09ad333aae91d7e1b6d366bd2`

These are the recovered Production-configured Library snapshot hashes. They are not the previously recorded hashes of the isolated TEST copy; do not substitute one variant for the other. The files do not embed a semantic patch/build label proving they are byte-identical to the later `v4.14.11.3` test-folder build, so this audit labels them as the recovered v4.14 Production-configured source snapshot rather than claiming a later patch-level identity.

## Exact import sequence

In `erp_import_helper.py`:
1. Downloads six ERP workbooks: Cement Dispatch, Clinker Dispatch, Under Loading, Trade-Non Trade details, Cancelled Invoices, Scrap Sales.
2. Starts `upload_reports(...)` only if all six workbooks downloaded successfully.
3. Keeps the 30-minute UI auto-repeat as a separate Tk timer option; the Windows Task Scheduler is separately configured outside this source.

In `direct_cloud_upload.py`, `upload_reports()`:
1. Requires all six workbook names.
2. Parses and validates all six workbooks before Production sign-in.
3. Builds normalized invoice-number maps for Cement and Trade/Non-Trade and requires the invoice sets to match one-to-one, with no duplicate invoice keys.
4. If they do not match, raises `Cement and Trade/Non-Trade invoice sets do not match one-to-one; no data was uploaded.` **This happens before Production sign-in and before any RPC write.** Therefore the reported mismatch is an all-or-nothing preflight stop for that run, not a partial Cement upload.
5. If the sets match, Trade/Non-Trade supplements only blank Cement operational fields (customer, warehouse, sales channel, OA, packslip, vehicle, state, district, transporter code/name). Cement invoice date, product, quantity, GST and already-populated values remain authoritative.
6. Signs in to Production and checks active profile role; `require_admin=True` is used for the upload.
7. Calls the following write RPCs in order:
   - `save_cement_dispatch_details` (batches of 500)
   - `save_clinker_dispatch_details` (batches of 500)
   - `save_under_loading_packslip_import` (single current-snapshot payload)
   - `save_cancelled_dispatch_invoices` (batches of 1,000, if nonempty)
   - `save_scrap_sales` (batches of 500, if nonempty)

## Critical finding: Cement detail rows are not staged as saved report lines

The recovered `upload_reports()` calls `save_cement_dispatch_details` for Cement rows, but contains no call to `stage_report_lines` or `commit_report_lines`. It does not otherwise write `private.report_import_lines` or `private.report_saved_lines`.

This proves the recovered helper's Cement path saves the Cement operational-detail table without performing the separate saved-report-line staging/commit flow. That directly explains the Production audit finding: a Cement invoice can exist in `private.cement_dispatch_details` but be absent from invoiced `private.report_saved_lines`. The Weighbridge transaction report currently derives its invoiced dispatch candidates from `report_saved_lines`, so those direct Cement rows are invisible to that candidate source unless another workflow creates the saved line.

This is not merely a missing enrichment field: the recovered source has no saved-line commit call at all. Trade/Non-Trade is used only as a validated enrichment workbook; it is not separately uploaded as saved report lines by this function.

## Partial-failure behavior

The RPC calls are sequential and are not wrapped in a client-side database transaction. The exception handler explicitly warns that earlier RPCs may already be committed if a later RPC fails. Therefore a future retry/repair design must be idempotent and must inspect each dataset's Production result before rerunning.

## Safe next engineering step

- Preserve the current Production helper and its existing 30-minute task.
- Do not patch the helper, call additional Production RPCs, backfill business rows, or modify the live Weighbridge RPC without the user's separate explicit approval.
- Prepare a source-level correction proposal that keeps the existing four-phase Weighbridge allocation stable and adds eligible direct Cement invoice candidates only in the second pass for rows still marked `NO MATCH`, as already regression-tested in the separate rolled-back SQL harness.
- Separately design how the helper should stage/commit report lines for Cement (and verify Clinker behavior) so that each uploaded invoice is represented in the saved report-line source used by downstream reports.
- Before calling any helper build "latest v4.14.11.3", verify its full source tree/build manifest against the user's actual Production package; the recovered Library snapshot is the exact prior source available here, but does not carry that patch-level identifier.

## Change boundary

Static inspection only. The files were materialized to the working container for hashing/inspection; the user's Library files were not modified. No helper source was patched, no Production RPC was called, no Production data/schema/grants/RLS was changed, no portal/APK was deployed, no scheduler or traffic was changed, and no staging resource was accessed.
