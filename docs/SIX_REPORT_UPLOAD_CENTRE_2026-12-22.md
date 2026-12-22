# Six-workbook ERP upload option

**Date:** 22-Dec-2026  
**Source branch:** `feature/six-report-upload-centre-2026-12-22`  
**Base source branch:** `feature/apk-aligned-excel-and-upload-centre`  
**Scope:** Portal source only. No Production deployment or database changes.

## Portal workflow

Admin Upload Centre now has a default Dispatch option named **All Six ERP Reports — one upload action**. It presents six file selectors on the same screen:

1. Cement Dispatch
2. Clinker Dispatch
3. Under Loading / Packslip Details
4. Trade / Non-Trade details
5. Cancelled Invoices
6. Scrap Sales

All six workbooks must be selected and fully parsed before the **Upload All Six to Production** button becomes available. The UI shows row counts, validation errors, duplicate rows skipped, row limits, and per-dataset progress. Clear All Files resets the six native file controls and their previews.

## Preflight rules

- Cement and Trade/Non-Trade must have the same unique invoice set. This is checked before the first RPC call.
- Trade/Non-Trade only fills blank Cement operational fields: customer, warehouse, sales channel, OA, packslip, vehicle, state, district, transporter code and transporter name. It is not independently uploaded.
- Cancelled Invoices requires cancellation-specific `InvoiceType`, invoice-number and invoice-date headings and nonblank invoice types on each row. An ordinary Dispatch export with `InvNo` / `Dispatchdate` is rejected instead of being treated as a cancellation list.
- Duplicate cancellation invoice rows, duplicate Scrap invoice/item rows and duplicate Scrap line keys block the six-file upload and must be corrected in the source workbooks. Scrap parsing requires the `ReportType: SCRAP / Invoice Wise GST` title and complete GST headings (including CustomerCode, VehicleNo, Warehosue, BasicValue, GST and Totalvalue); an ordinary Dispatch-shaped workbook is rejected. Scrap parsing preserves the ERP blank-leading-column layout and source-row provenance.
- Row limits match the recovered helper: 10,000 for Cement, Clinker and Under Loading; 1,000 for Cancelled Invoices; 500 for Scrap Sales.
- Workbook heading normalization handles ERP `Utility:` / `Utitlity:` prefixes. Date parsing accepts the same DMY-first then MDY fallback used by the helper. Scrap optional financial values remain null when blank (the existing RPC applies its established defaults), and its source row number/payload are retained.

## Production RPC sequence

The new portal action uses the existing Production RPCs already used by the recovered v4.14 helper; it does not call the staging-first `save_combined_dispatch_import` RPC:

1. `save_cement_dispatch_details` — batches of 500.
2. `save_clinker_dispatch_details` — batches of 500.
3. `save_under_loading_packslip_import` — one current-snapshot replacement call with file SHA-256 metadata.
4. `save_cancelled_dispatch_invoices` — batches of 1,000, when rows exist.
5. `save_scrap_sales` — batches of 500, when rows exist.

The sequence mirrors the helper. It is **one UI selection and one submit action**, not one six-dataset PostgreSQL transaction. The five existing RPC groups commit independently. If a later call fails, earlier successful writes remain committed; the UI reports saved counts and warns against blindly retrying. A user must inspect each dataset before retrying.

## Authorization boundary (Production RPC definitions audited read-only)

The six-file control remains restricted to the Admin Upload Centre because the existing Production RPCs enforce different role scopes:

- Cement Dispatch, Clinker Dispatch and Under Loading accept active `admin`, `dispatch_uploader` or `uploader` profiles (with the existing date guards retained).
- Cancelled Invoices and Scrap Sales explicitly require `private.is_admin()`.
- Trade / Non-Trade is enrichment only and does not call a separate RPC.

The portal must not expose an enabled six-file submit action to a dispatch uploader who lacks the existing administrator permission for Cancelled Invoices and Scrap Sales. No Production grants, role checks or RPC permissions were changed. A non-admin Dispatch Upload screen therefore cannot safely submit all six datasets as one action without a separately approved authorization change.

## Known source behavior not changed here

- The Cement detail RPC writes operational Cement details. As established in the recovered v4.14 source audit, this flow does not call `stage_report_lines` or `commit_report_lines`; therefore this UI addition does not by itself populate `report_saved_lines` or resolve the separately documented Weighbridge candidate-source gap.
- The feature branch's `save_combined_dispatch_import` migration is explicitly marked staging-first and is not used by this new option.
- The workflow is restricted to the Admin Upload Centre. Existing standalone four-file, cancellation, Scrap and other upload options remain available. The non-admin Dispatch Upload Centre now displays an explicit explanation that Cancelled Invoices and Scrap Sales require administrator access and directs the operator to sign in with an active administrator account for the six-workbook action.
- If an RPC response is lost or times out, the current RPC may have committed even though the browser did not receive confirmation. The UI now instructs the operator to reconcile the affected Production dataset(s), including the currently running dataset, before retrying. This prevents an unsafe blind re-submit; it does not make the five RPC groups transactional.

## Verification and change boundary

- Static source review confirms the new component references only the five existing Production RPC names listed above.
- The branch has not been deployed. The currently live Production portal source branch was not established by this change; this work is a reviewable source branch based on the existing APK-aligned portal feature branch.
- No Production RPC, schema, grant, RLS policy, data row, APK, scheduler or traffic was changed. No staging database or application was accessed.
- GitHub Actions build checks passed for source revision `4b8b608899c351b3a8d125d244eccbc5e5e1b7ef`, including strict v4.14 Scrap workbook signature checks, duplicate Scrap line-key validation, and the Clear All state fix. The live portal source/deployment path also remains unconfirmed.
- Latest GitHub Actions build check passed for commit `24c0a8347ab09bd38b681aade9a7a1abe31a29da` (run `50991394735`): dependency installation and portal build both completed successfully. This verifies compilation only, not browser/runtime or Production data behavior.
- PR #7 currently targets `feature/apk-aligned-excel-and-upload-centre`, not the repository's `main` branch. It remains open and draft. It has not been merged, retargeted, or deployed to GitHub Pages.
- The existing repository README states that its starter package is not a verified export of the live ChatGPT Site and that no Production deployment is configured. The GitHub Pages URL therefore must not be treated as updated by this feature branch.


## Latest source build verification — 22-Dec-2026

- Commit `2ba72d50cd5cb3196c1c226008d2e623b3cb64af` passed GitHub Actions build run [50992079183](https://github.com/gmrgstsolutions-netizen/Commercial-reports-portal/actions/runs/50992079183) and PR check run [50992086315](https://github.com/gmrgstsolutions-netizen/Commercial-reports-portal/actions/runs/50992086315).
- The build job completed dependency installation and the portal build successfully.
- This is a source compilation check only. It does not establish browser/runtime behavior against Production, verify the six ERP exports end-to-end, or constitute a Production deployment.
- PR #7 remains draft and targets `feature/apk-aligned-excel-and-upload-centre`; it is not merged to `main`.
- The authoritative source project for the existing live ChatGPT Site remains unidentified. Do not deploy this starter package as a replacement until source parity is established and the exact Production deployment is approved.
