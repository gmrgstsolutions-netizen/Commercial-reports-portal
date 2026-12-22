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
