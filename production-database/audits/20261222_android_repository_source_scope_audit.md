# Android repository source-scope audit

**Date:** 22-Dec-2026  
**Repository inspected:** `gmrgstsolutions-netizen/sales-dispatch-reports-android`  
**Branch inspected:** `main`  
**MainActivity blob:** `83c573247439c908773559af9313713307676332`  
**Gradle blob:** `350461a188d0aefe462b48956e08a962bf6c418f`

## What the accessible Android source does

The current default-branch `MainActivity.java` is a cloud report client:
- Authenticates through the `app-login` Edge Function and `get_my_app_access`.
- Loads upload-history metadata from `report_uploads` and summary rows from `report_summaries`.
- Calls report RPCs, including `get_weighbridge_transaction_report`, to render current cloud reports.
- Contains report export/share and admin/viewer access flows.

The source does not contain references/calls to:
- `save_cement_dispatch_details`
- `stage_report_lines`
- `commit_report_lines`
- `save_clinker_dispatch_details`
- `report_saved_lines`
- `report_import_lines`

The Android app therefore cannot be used to explain the ERP Import Helper's Cement-detail and saved-line upload sequence. Its `loadUploads()` method reads the `report_uploads` table; that is an upload-history display, not proof of a client-side data-import/write path.

## Version metadata

The inspected `app/build.gradle.kts` sets:
- `applicationId`: `com.bhushan.salesdispatch.viewer`
- `versionCode`: 61
- `versionName`: 2.0.4
- Supabase Production project URL: `https://arimgpcocnbuumwfxkmp.supabase.co`

These are source-tree build settings only. They do not establish which APK is currently installed or deployed to users.

## Documentation discrepancy

The repository README says the app uploads an Excel workbook and produces product-wise reports. The inspected current `MainActivity.java` instead reads cloud upload metadata and cloud report data; it does not include workbook file-picker/import code or the Cement/Clinker import RPC calls listed above. The README may describe an earlier version or a separate workflow and should not be treated as evidence of the current helper upload implementation.

## Conclusions and next verification

1. Keep the Android report client, ERP Import Helper, and secure web portal as separate source/audit tracks.
2. Do not infer helper behavior from this Android repository.
3. Do not replace or build an APK from this source without confirming that this branch/commit is the approved live APK source and obtaining explicit Production build/release approval.
4. The authoritative v4.14 Import Helper source is still required to diagnose whether it stages and commits saved report lines after the Cement invoice detail upsert.

No Android source, APK, Production database, portal deployment, scheduler, or traffic was changed by this audit. No staging resources were accessed.
