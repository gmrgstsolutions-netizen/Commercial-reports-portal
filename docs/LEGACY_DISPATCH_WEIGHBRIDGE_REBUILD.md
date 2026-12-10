# Legacy Dispatch and Weighbridge Workflow Rebuild

## Scope and safety boundary

This work is isolated to the new Commercial Reports portal repository and the feature branch `feature/legacy-dispatch-weighbridge-rebuild`. The old portal repository, deployment, database and live workflows are out of scope and must not be modified.

Preserve existing authentication, role checks, date restrictions, deduplication, report RPCs, report calculations and data. Do not replace or weaken existing security checks. Do not write production data as part of UI development.

## Screenshot-derived workflow

Reference: user-provided `Screenshots.docx`, five pages.

### Dispatch upload

The uploader view shows four file inputs, in this order:

1. Cement dispatch file
2. Clinker dispatch file
3. Under loading file
4. Trade / Non-Trade invoice-wise file

The screen displays the signed-in Shift Incharge, explains that dispatch files append without duplicates and under-loading replaces the allocated lines for the uploaded dates, and provides a clear-selected-files action.

After selecting files, the old portal shows one consolidated import summary (report dates, products, unique data rows, duplicates removed, dispatch rows and under-loading rows). It then displays a clear PREVIEW READY / DATA IS NOT SAVED TO CLOUD YET state and a separate **CONFIRM AND SAVE TO CLOUD** action.

The admin screenshot also includes an admin-only mapping area. Preserve its existing role boundary; do not expose mapping controls to uploaders.

### Dispatch report

The screenshot shows a report-date selector and a dispatch report with:
- Product-wise OD / MTD / YTD quantities
- State and district summaries
- Additional sales-channel / dispatch breakdowns

The image is captioned as a Weighbridge portal screen, but the report itself is headed **DISPATCH REPORT**. Treat it as the Dispatch report reference, not a Weighbridge report template.

### Weighbridge upload

The screenshot shows three inputs:
1. Review Report
2. Pending Report
3. Card Issue Details

It also shows controls to check files and prepare records, calculate and save weighbridge data, select a report date, and generate a consolidated Weighbridge report.

## Current new-portal source inventory (verified at base commit)

- `main.jsx` already exposes Dispatch upload choices for Cement Dispatch and Clinker Dispatch.
- `CementDispatchUpload.jsx` parses the existing Cement workbook and calls `save_cement_dispatch_details`; it currently submits directly after its own preview.
- `ClinkerDispatchUpload.jsx` parses the existing Clinker invoice workbook and calls `save_clinker_dispatch_details`; it currently submits directly after its own preview.
- The Dispatch upload workspace does not yet include the Under Loading or Trade / Non-Trade file inputs, nor a single four-file consolidated preview/confirmation.
- The Weighbridge Reports workspace has read-only report selectors and existing report RPC calls. The Weighbridge Uploads workspace currently states that no upload screen is connected.
- The Supabase database contains private tables `weighbridge_completed`, `weighbridge_under_loading`, `weighbridge_outside_gate` and `weighbridge_upload_log`.
- The verified Weighbridge save functions are `save_weighbridge_completed(p_rows, p_source_file)` and `replace_weighbridge_snapshot(p_kind, p_rows, p_source_file)`. Both are SECURITY DEFINER and explicitly require an active profile with role admin, uploader or weighbridge_uploader. The snapshot function accepts only `under_loading` and `outside_gate`; it replaces the corresponding current snapshot and logs the import. The completed function upserts by line_key and records duplicate counts. Use these RPCs only after the source workbook-to-row mappings are verified; do not write directly to the private tables.
- The screenshot's Review Report / Pending Report / Card Issue Details labels appear to correspond to the completed / under-loading / outside-gate datasets, but the exact file-column mappings must be confirmed from actual sample workbooks before implementing parsing.

## Implementation sequence

1. Keep this work on the isolated feature branch until verified; do not change the old portal or merge into the current deployment branch prematurely.
2. Inventory and verify the existing Supabase functions and source workbook layouts for Under Loading, Trade / Non-Trade, and all three Weighbridge files.
3. Refactor the existing Cement and Clinker parsers into reusable parse/validate steps so all four Dispatch files can be selected together and previewed together without saving early.
4. Implement the old portal's consolidated preview and explicit final confirmation only after all four dataset mappings and save semantics are verified. Preserve append/dedupe for invoiced dispatch lines and date replacement only for allocated/under-loading lines.
5. Implement Weighbridge file checks, preview and final save only after the authoritative backend pipeline and file formats are verified. Preserve the existing report date selection and report RPCs.
6. Run build and regression checks; compare the new portal screens with the screenshots. Merge/deploy only after the feature is verified.

## Explicit non-goals

- Do not modify the old portal repository or its deployment.
- Do not change live database tables or data as part of this UI rebuild.
- Do not invent workbook column mappings, RPC names, table writes or duplicate rules.
- Do not change the existing Dispatch or Weighbridge report calculations while rebuilding uploads.
