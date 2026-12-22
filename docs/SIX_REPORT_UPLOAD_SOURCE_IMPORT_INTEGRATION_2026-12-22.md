# Six-report upload integration on supplied portal source

**Date:** 22-Dec-2026  
**Base:** `source-import/starter-portal-2026-11-21`  
**Working branch:** `feature/six-report-upload-on-source-import-2026-12-22`  
**Scope:** Source-only integration and build validation. No deployment.

## Source alignment

The supplied source branch was verified as the requested baseline. Its Dispatch Upload Centre is the earlier two-option screen (Cement Dispatch and Clinker Dispatch) and does not contain the later `AdminUploadCentre` component or the combined-dispatch parser. The six-report workflow was therefore adapted to this baseline rather than copying the much larger `main.jsx` from the later APK-aligned feature branch.

## Changes

- Added `SixReportUpload.jsx` and its shared `CombinedDispatchUpload.jsx` parser dependency.
- Added the date-normalization helper `dispatch/isoDate.js`.
- Added an **All Six ERP Reports — one upload action** selector option to the supplied Dispatch Upload Centre.
- The option is rendered only when the authenticated profile role is `admin`; non-admin dispatch uploader accounts retain the existing Cement and Clinker options.
- On successful completion, the UI refreshes Dispatch and Scrap reports.
- Added a source-import-specific GitHub Actions build workflow. It runs dependency installation and `npm run build` only; it has no Pages deployment permissions or deploy job.

## Six workbook scope

1. Cement Dispatch
2. Clinker Dispatch
3. Under Loading / Packslip Details
4. Trade / Non-Trade details
5. Cancelled Invoices
6. Scrap Sales

The component retains the previously reviewed preflight rules, including exact Cement/Trade invoice-set reconciliation, cancellation-specific workbook headings, Scrap Invoice Wise GST signature checks, duplicate checks, per-RPC progress, and reconciliation warnings after a lost/timeout response.

## Authorization and data safety

- The six-file action is administrator-only because the existing Production Cancelled Invoices and Scrap Sales RPCs explicitly require administrator privileges.
- Existing Production RPCs are called; no RPC definitions, grants, role checks, RLS policies, schema, or data rows were changed.
- The upload sequence is one UI action but multiple independently committed RPC groups, not one database transaction. A timed-out/lost response requires reconciliation before retry.
- No Production deployment, GitHub Pages deployment, traffic switch, APK update, scheduler change, or staging work was performed.

## Validation boundary

A successful GitHub Actions build will prove compilation only. It will not prove browser runtime behavior, actual ERP workbook compatibility, end-to-end Production uploads, or Production deployment readiness. Actual six-workbook ERP exports still need a controlled review before publication.

## Individual and selected-report upload support — 22-Dec-2026

The administrator's six-report upload panel now permits one or more selected datasets to be submitted; it no longer requires all six workbooks. Only selected workbooks are parsed, preflight-validated, and sent to their existing save RPCs. Supported independently savable datasets are Cement Dispatch, Clinker Dispatch, Under Loading, Cancelled Invoices, and Scrap Sales. Cement can be saved without Trade/Non-Trade; in that case, no Trade/Non-Trade enrichment is applied. If both Cement and Trade/Non-Trade are selected, their unique invoice sets must still match exactly before any selected Production write begins.

Trade/Non-Trade is an enrichment-only workbook and has no independent save RPC. Selecting it without Cement is blocked with an explanation; it can accompany Cement and other selected datasets. Under Loading remains a current-snapshot replacement when selected. Existing row validation, duplicate checks, row limits, role restrictions, and per-RPC partial-commit/reconciliation warnings remain in force. The UI reports only the selected datasets as submitted.

This is a source/UI workflow change using the existing Production RPCs; it does not add or change database functions, permissions, or schema. The change is not considered Production-published until the PR is approved, merged, and the GitHub Pages deployment is verified.


## One Excel workbook with six report worksheets — 22-Dec-2026

The upload centre now also provides a single .xlsx/.xls selector for the six-report ERP workbook. The selected file is parsed worksheet-by-worksheet; the parser identifies each dispatch worksheet by both its required headings and its ERP title signature (CEM, CLN, Packslip Details, or Itemwise Trade/Non-Trade). Scrap and Cancelled retain their own report-specific heading/title checks. All six worksheets must parse successfully before the combined-workbook Save button is enabled. The existing individual-report selectors remain available.

The combined-workbook selector maps the six worksheets to the existing six report parsers and the same existing five Production save RPC paths; Trade/Non-Trade remains enrichment-only for Cement. It does not introduce a new database transaction or atomicity claim: the existing RPC/batch commit and partial-failure reconciliation behavior remains unchanged. Selecting an individual file after combined mode clears the combined selection first.

The attached workbook All Six upload files-different sheets.xlsx was inspected directly. Worksheet names: Cement, clinker, Scrap, Cancelled, Under Loading, Trade  Non-Trade. Observed data-row counts: Cement 3,325; Clinker 953; Scrap 2; Cancelled 6; Under Loading 24; Trade/Non-Trade 3,325. Cement and Trade/Non-Trade each contain 3,325 unique invoice numbers and their invoice sets match exactly. The workbook remains a validation fixture only; no rows were uploaded to Production.

This is a source/UI-only change. It does not change Production database objects, permissions, APK, Import Helper, scheduler, or Production portal deployment state.
