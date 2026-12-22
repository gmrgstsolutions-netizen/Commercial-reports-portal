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

## Known source behavior not changed here

- The Cement detail RPC writes operational Cement details. As established in the recovered v4.14 source audit, this flow does not call `stage_report_lines` or `commit_report_lines`; therefore this UI addition does not by itself populate `report_saved_lines` or resolve the separately documented Weighbridge candidate-source gap.
- The feature branch's `save_combined_dispatch_import` migration is explicitly marked staging-first and is not used by this new option.
- The workflow is restricted to the Admin Upload Centre. Existing standalone four-file, cancellation, Scrap and other upload options remain available.

## Verification and change boundary

- Static source review confirms the new component references only the five existing Production RPC names listed above.
- The branch has not been deployed. The currently live Production portal source branch was not established by this change; this work is a reviewable source branch based on the existing APK-aligned portal feature branch.
- No Production RPC, schema, grant, RLS policy, data row, APK, scheduler or traffic was changed. No staging database or application was accessed.
- GitHub Actions build checks passed for source revision `5d8a0967dd8aab5ac29158af97a470a69281e08d`. Subsequent validation corrections (including strict v4.14 Scrap workbook signature checks and the Clear All state fix) are committed after that build and require a fresh successful build before this branch is considered build-verified. The live portal source/deployment path also remains unconfirmed.
