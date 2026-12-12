# Implementation record — 12-Dec-2026

## Attendance permission decision

The general `uploader` role is intentionally retained as an allowed attendance submitter. This is the user's explicit confirmation on 12-Dec-2026. The current staging policy is:

- Active Admin and active Uploader may INSERT attendance rows.
- An uploader may submit attendance but cannot UPDATE or DELETE submitted attendance.
- Only Admin may UPDATE or DELETE attendance.
- Active users retain attendance read access.

No attendance policy change is required. Preserve this behavior in future UI and database changes.

## General uploader permission audit

Read-only inspection of staging project `tcyhmoazqycmvuuvkolh` confirmed that the generic `uploader` role is accepted by the backend for:

- Cement dispatch imports (including the source-archive import RPC).
- Clinker dispatch imports.
- Weighbridge completed weighments.
- Weighbridge under-loading and outside-main-gate snapshot uploads.
- Packing Plant shifts, running intervals, stoppage entries and daily stoppage reasons.
- Attendance INSERT submissions.

Admin-only actions remain admin-only, including cancelled-invoice imports, Packing Bag uploads, attendance UPDATE/DELETE, and Packing Plant stoppage UPDATE/DELETE.

The Weighbridge under-loading and outside-gate functions replace their respective current snapshots; the uploader UI warns that the operation is a full snapshot replacement. This must remain explicit in the preview/confirmation flow.

## Source-of-truth and change-control instruction

The user explicitly requires that **all ongoing and future portal work be retained in source code**. Therefore:

1. Every lasting frontend change must be committed to the active feature branch in its real component/style files.
2. Every lasting database change must have its exact timestamped SQL migration committed under `supabase/migrations/`, matching the applied migration version.
3. Approved business rules and implementation decisions must be recorded in `docs/MASTER_SOURCE_OF_TRUTH.md` or a linked implementation record under `docs/`.
4. Do not treat ad-hoc SQL, dashboard edits, chat instructions, or a successful staging deployment as a substitute for committed source.
5. Keep staging and production separate. Production remains read-only unless the user separately authorizes a specific production change.
6. State separately whether each change is source-committed, migration-applied, deployed, and runtime-tested.

## Database migration source recovery

The staging database migration history contains version `20261212072125` named `lock_down_cement_dispatch_import_rpc`. The matching SQL source is committed in this branch as:

`supabase/migrations/20261212072125_lock_down_cement_dispatch_import_rpc.sql`

This migration revokes execution from PUBLIC, anon and service_role, and grants execution to authenticated. The function body continues to enforce the active profile role check. The migration was already applied to staging; adding the file here records the exact applied SQL in version control and does not reapply it.

## Verification boundary

This record reflects a read-only staging permission audit and the user's explicit attendance-role decision. It does not claim that an authenticated end-to-end upload was performed. Actual sign-in and upload tests still require the user to test with their account in the staging portal.

## Weighbridge snapshot upload safety correction
- Read the staging definition of `public.replace_weighbridge_snapshot(text,jsonb,text)` without changing database data.
- Confirmed the RPC is a full snapshot replacement and rejects payloads over 1,000 rows.
- Found the frontend incorrectly split larger workbooks into multiple calls to this replacement RPC; each call erased the preceding batch.
- Updated `WeighbridgeUpload.jsx` to submit one complete snapshot in one RPC call and block workbooks over 1,000 rows with a clear warning. It explicitly tells users not to split the workbook across multiple uploads.
- This is a frontend-only safety correction. No database objects or data were changed.
- Commit: `4650cdcc40033b47cbe33d0ce795df2d37ef1523`.

## Weighbridge snapshot reconciliation feedback
- Updated `WeighbridgeUpload.jsx` to display the database-reported received and saved row counts after a snapshot replacement.
- Outside Main Gate uploads now explicitly show rows excluded because their vehicles already exist in the Pending snapshot.
- This is a frontend-only reporting change; no database records or schema were changed.
- Commit: `e78953b7af892e5f6ce2e76bc8f44a74de61169f`.
## Cement Dispatch import row reconciliation
- Updated `CementDispatchUpload.jsx` success feedback to distinguish source rows submitted, operational rows inserted/updated, and source rows archived.
- The UI now flags a mismatch if either the operational affected-row count or source archive count differs from the submitted workbook row count.
- Staging function contract was inspected read-only: import accepts 1–10,000 rows, batches operational writes in groups of 500 within the RPC transaction, and archives source rows.
- No database records or schema were changed; authenticated upload remains untested.
- Commit: `6b315575c4d9b2784a71914cfc9b744eb4b1335f`.

## Staging build bundle optimization
- Vercel preview for commit `6b315575c4d9b2784a71914cfc9b744eb4b1335f` built successfully, but Vite reported a 3.0 MB main JavaScript chunk (about 949 KB gzip).
- Added explicit Rollup vendor chunk groups for React, Supabase, XLSX/xlsx-js-style, and ExcelJS in `starter/andhra-cements-portal/vite.config.js`.
- This changes build output organization only; it does not change report logic, database calls, permissions, or upload behavior.
- Pending verification: inspect the next staging deployment build output and confirm all chunks load correctly in the browser.
- Source commit: `d23be4c192e902a3883fd6dd99d70866902dea09`.

## Verified staging bundle split
- Vercel preview deployment `dpl_9zSCNBDbMgTJkHmVpg6ycbXLbZ43` for commit `2ba3191d42a54520ed3943abde440d3e7b0f9b3d` reached `READY`.
- Build completed successfully (Vite 6.4.6; 1,647 modules transformed).
- Emitted assets: main `index-6IaPGhCV.js` 370.01 kB (99.32 kB gzip); React vendor 143.55 kB (45.97 kB gzip); Supabase vendor 232.04 kB (60.58 kB gzip); spreadsheet vendor 1,301.31 kB (467.22 kB gzip); ExcelJS vendor 939.64 kB (271.01 kB gzip).
- The main application bundle is now substantially smaller, but Vite still warns that the spreadsheet and ExcelJS chunks exceed 500 kB. This is a remaining optimization item, not a failed build.
- Source inspection found eager XLSX/xlsx-js-style/ExcelJS imports in `src/main.jsx`, plus XLSX/ExcelJS imports in Packing Plant reports. A follow-up should lazy-load spreadsheet functionality at the user action/report boundary, with regression checks for workbook import/export before changing these paths.
- No application runtime/browser test or authenticated upload test is claimed. No database or production changes were made.
- Preview URL: https://commercial-reports-andhra-cements-staging-8cunoioma.vercel.app
