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

## Lazy spreadsheet loading — 14-Dec-2026
- Removed eager XLSX and ExcelJS imports from the portal entry point and from the report/upload components. Spreadsheet libraries are now loaded with dynamic imports only when a user selects a workbook, downloads an Excel file, or opens the related template/export action.
- Updated the main portal's Packing Bags workbook import/export, Cement Dispatch import/export, Weighbridge import, Packing Bags consumption upload, Cancelled Invoice import, Clinker Dispatch import/export, Scrap Sales import/export, Cement + Trade reconciliation, Packing Plant reports, and Packing Plant registers/payroll tools.
- Removed the unused eager `xlsx-js-style` import from the main entry point.
- Replaced synchronous Excel serial-date decoding in these components with equivalent date conversion based on Excel's 1899-12-30 date system, so date validation no longer forces XLSX to load before a workbook action.
- Source commits on `feature/legacy-dispatch-weighbridge-rebuild`:
  - Main portal: `e2d0673486b9aad1cdfe20531a1088055368095c`
  - Cement Dispatch: `929b33aad844f0018d31be16c67e9ad6fb904854`
  - Weighbridge: `37d580a495bbfaf662fec1b136d66ad2ba23f81a`
  - Packing Bags usage: `36d470b3233ea7bebc45279585bc40c762da2460`
  - Packing Plant reports: `0635a116eb618a59c9773f1a5e46c8d584ce43b9`
  - Cancelled Invoices: `a191d7972ddfc735e8fb5ffaa899fc77ead8e482`
  - Clinker Dispatch: `159e3a074b72eeae05ea5b829bff3756fadb980f`
  - Scrap Sales: `04a70cddd7378aff7be682c1c9491626a8379848`
  - Cement + Trade reconciliation: `6117ad50353a9949770200b8f76bd8f04c7cdc50`
  - Packing Plant registers/payroll: `c76e34785b8cc755851cb1448d045e04c58d2450`
- This is a frontend code-splitting change only. No report business rules, database calls, role permissions, uploads, or database records were intentionally changed.
- Verification status at time of commit: source changes committed; build, browser runtime, Excel import/export regression tests, and authenticated staging upload tests are pending. Production and database remain untouched.

## Lazy spreadsheet loading — staging build verification (14-Dec-2026)
- Vercel staging deployment `dpl_A4rZYEiUhHUvmSiXgFQzmkniZTGK` for commit `c4e49edea241eaa71fe86bc911458fa4a4204f61` reached `READY`.
- Vite 6.4.6 completed successfully: 1,641 modules transformed; build completed in 7.22 seconds.
- Emitted assets: main entry `index-kgitNVLc.js` 374.45 kB (100.52 kB gzip); spreadsheet vendor 429.52 kB (143.08 kB gzip); ExcelJS vendor 940.20 kB (271.33 kB gzip); Supabase vendor 232.04 kB (60.58 kB gzip); React vendor 143.05 kB (45.82 kB gzip).
- Compared with the previous staging build, the XLSX vendor output decreased from about 1.30 MB to 430 kB. ExcelJS remains a large 940 kB chunk, but it is now loaded only when the user requests a workbook export/report action. Vite still prints a chunk-size warning for ExcelJS; this is expected to remain a follow-up optimization rather than being hidden by raising the warning threshold.
- The build proves compilation and output generation only. It does not prove browser runtime behavior, actual Excel workbook compatibility, or authenticated upload success. Those require staging browser regression checks.
- Preview URL: https://commercial-reports-andhra-cements-staging-6khwesue6.vercel.app
- No database records, schema, permissions, or production environment were changed.


## Clinker Dispatch lazy-load correction — 14-Dec-2026
- A post-build source audit found that `ClinkerDispatchUpload.jsx` still referenced the XLSX global in workbook read/export handlers without defining the dynamic loader. The initial static build did not catch this runtime-only ReferenceError.
- Added a local dynamic `loadXLSX()` helper and awaited it only when a Clinker workbook is selected or the validated preview workbook is exported.
- This restores the Clinker workbook preview/export path while keeping XLSX out of the initial portal bundle. No database calls, business rules, or data were changed.
- Source commit: `4ccd70df8d887f27ac355ac8c1898c0cfb9b9fe3`.
- A fresh staging build and browser workbook regression test are still required; do not treat the prior READY deployment as containing this correction.


## Clinker Dispatch correction — staging build verification (14-Dec-2026)
- Vercel staging deployment `dpl_7ZJVVp1DUehpH9ZXD1NtAjQx41ah` for commit `4ccd70df8d887f27ac355ac8c1898c0cfb9b9fe3` reached `READY`.
- Vite 6.4.6 transformed 1,641 modules and completed the build in 7.67 seconds.
- Output remained stable: main entry 374.57 kB (100.55 kB gzip), spreadsheet vendor 429.52 kB (143.08 kB gzip), ExcelJS vendor 940.20 kB (271.33 kB gzip), Supabase vendor 232.04 kB (60.58 kB gzip), React vendor 143.05 kB (45.82 kB gzip).
- The Clinker lazy-loader fix compiles successfully. This build does not by itself prove workbook read/export behavior in a browser; that regression test remains pending. ExcelJS chunk-size warning remains unchanged.
- Preview URL: https://commercial-reports-andhra-cements-staging-j115gjx4t.vercel.app
- No database or production changes were made.


## Clinker Dispatch cloud-save workflow — 14-Dec-2026

- Added a visible **Save to Cloud** action to the validated Clinker workbook preview. It is enabled only when all rows pass validation, the row count is at most 10,000, the staging connection is writable, and an authenticated Supabase client is present.
- The browser sends the workbook SHA-256, filename, worksheet, headers, mapped invoice fields and every original source row to `public.save_clinker_dispatch_import(p_file, p_rows)`.
- `InvoiceDate` is stored as `invoice_date`; `Shippeddate` remains `dispatch_date`. MT precision is preserved. Original source row JSON is archived separately for audit/recovery.
- Exact workbook re-uploads are idempotent by SHA-256. Duplicate invoice numbers within one workbook remain blocked during preview. The database operation is atomic: source-file metadata, operational invoice rows and source-row archive commit or roll back together.
- The source file SHA-256 is used as the invoice `source_key`, linking all invoices to the source file metadata used by downstream weighbridge matching. This also avoids creating new orphan invoice/source-file references.
- The RPC authorizes active `admin`, `dispatch_uploader`, and `uploader` profiles; non-admin users remain limited to dispatch dates from today through the previous 3 days. Direct table access to the new private source-row archive is revoked; the RPC is executable by authenticated users only and performs its own role check.
- Migration source: `supabase/migrations/20261214043251_clinker_dispatch_cloud_import.sql`.
- Staging Supabase migration applied: version `20261214043251`, name `clinker_dispatch_cloud_import`, project `tcyhmoazqycmvuuvkolh`. Production was not touched.
- Validation performed in a transaction and rolled back: a synthetic row saved with `saved_rows=1` and `archived_source_rows=1`; the second identical file call returned `duplicate_file=true` with zero additional rows. Post-rollback checks confirmed the synthetic invoice and source-file records were absent.
- Security advisor reviewed. The new RPC is intentionally a SECURITY DEFINER upload endpoint granted to authenticated only, with a profile-role check inside the function. Advisor warnings for authenticated SECURITY DEFINER functions are also present for existing portal RPCs; no anon/public execution grant was given to this new RPC. Private source-row archive has RLS enabled and no direct role grants.
- Frontend commits: cloud-save component `d6493145b72399c3d4d47f85680b24eda3558a32`; staging read-only prop `3f114cd80ef09ffd6a0e3afa09fa720856f5fafd`; action styling `f75add3fa9172e3faf33ea6de64621d31fe2d0fa`.
- Migration source commits: `bf85d7bbe0bd6ca90f5569c96031c5ef74055c03`, timestamp alignment `43cd14b5eecf4576b07e97eaf7d6403d2d402fa1`, duplicate filename cleanup `d6145866f5efd4c88543a11b78422b7a6d05e940`, and schema-reload notification `bcde1c99996fb8ec67c4806987c3d27330704f22`.
- No actual workbook rows have been uploaded yet. The user must use Save to Cloud on the staging preview and confirm the returned counts. Browser end-to-end upload testing remains pending.
- The previously source-controlled `20261212000400_clinker_customer_report_invoice_date.sql` migration remains unapplied. It separately changes invoice-linked customer OD / MTD / YTD date calculations to use `InvoiceDate`; it was not included in this upload migration.
- No production database, production portal, or production data was changed.


### Staging build verification — Clinker cloud-save UI (14-Dec-2026)
- Vercel deployment `dpl_CCMq4vX52wP8a4SyQbtUjqDxcW64` for branch commit `59f2dd9073dee8ccba513ecaf55b5b79f4c2ce3f` reached `READY`.
- Build: Vite 6.4.6, 1,641 modules, 6.95 seconds.
- Output: main entry 376.95 kB (100.94 kB gzip); spreadsheet vendor 429.52 kB (143.08 kB gzip); ExcelJS 940.20 kB (271.33 kB gzip); Supabase 232.04 kB (60.58 kB gzip); React 143.05 kB (45.82 kB gzip).
- Preview URL: https://commercial-reports-andhra-cements-staging-joa9atslo.vercel.app
- Build verification does not substitute for a signed-in browser upload. The user should test the Save to Cloud button with the intended Clinker workbook and confirm saved/archive counts.


## 2026-12-14 — Clinker duplicate-invoice validation clarity
- Updated `starter/andhra-cements-portal/src/ClinkerDispatchUpload.jsx` to group repeated Clinker invoice numbers and display each duplicate invoice with every Excel row number where it occurs.
- Replaced the misleading “all rows are validated and included in the export” message with an accurate statement that all rows are checked and export/cloud save require a fully valid workbook.
- Duplicate invoice numbers remain blocking because the Clinker dispatch import is one row per invoice; no duplicate records are silently discarded or merged.
- Git commit: `2866775d5f1c189614a370f0e82d1b3b61143602`.
- This is a source-code-only validation/UI correction. No database migration, staging data change, or production change was made.


## 2026-12-14 — Combined Dispatch Upload contract
- Added `docs/COMBINED_DISPATCH_UPLOAD_IMPLEMENTATION_CONTRACT.md` on the feature branch. It defines the single-page/four-selector workflow, one-RPC all-or-nothing transaction requirement, dataset-level validation and archive contracts, role/date enforcement, packslip reconciliation, Trade/Non-Trade enrichment rules and staging acceptance tests.
- Confirmed from staging SQL definitions that `save_cement_dispatch_import` currently archives Cement source rows and calls the legacy summary writer within its own transaction, but does not enforce the India-local date window. `save_clinker_dispatch_import` does enforce the India-local today-through-previous-three-days window for non-admin users and archives its source rows.
- Confirmed `get_trade_non_dispatches` is a report-reading function, not a Trade/Non-Trade import API. Confirmed `private.weighbridge_under_loading` is a weighbridge record structure (Pass No / RF Code / first weight etc.) and is not suitable for the Packslip Details workbook.
- Confirmed the current Dispatch Upload Centre still exposes separate Cement, Clinker and Cement + Trade/Non-Trade screens. Attendance Excel is still Admin-only through Packing Plant Registers.
- No database changes, imports, data corrections, or deployments were performed in this step. Production remains untouched; the contract is documentation only and does not authorize migration execution.
- Contract commit: `5dd7f1ec4c089d82824d8a24fa4d68d71d9b9a5f`.


## 2026-12-14 — Packslip and Trade source storage migration authored
- Added additive migration `supabase/migrations/20261214090000_dispatch_packslip_trade_source_storage.sql` on the feature branch.
- Introduces an immutable Packslip Details source-file archive and per-row archive, plus a separate current Packslip snapshot. This is explicitly distinct from `private.weighbridge_under_loading` and does not change existing weighbridge or report tables.
- Introduces an immutable Trade/Non-Trade source-file and source-row archive keyed by normalized invoice number and source provenance. Quantity is retained only as source data; the eventual reconciliation contract must not add it to Cement quantity.
- Adds RLS and revokes direct API-role access to all new private tables. No public import RPC is exposed yet; writes are reserved for the future authenticated atomic batch function.
- Migration is source-controlled only and has NOT been applied to staging or production. No rows or current snapshots were changed.
- Migration commit: `3cde05250d74f6028be78dc3cbf4ab6635bff9f6`.


## 2026-12-14 — Atomic combined dispatch RPC authored (not applied)
- Added `supabase/migrations/20261214100000_atomic_combined_dispatch_import.sql` defining `public.save_combined_dispatch_import(p_batch jsonb)`.
- The RPC accepts any selected combination of Cement, Clinker, Packslip Details Under Loading, and Trade/Non-Trade source workbooks. It performs a single role check and validates selected dataset envelopes and uploader date windows before calling any writer.
- Cement and Clinker continue through their existing source-aware import functions inside the caller's PostgreSQL transaction. An exception from any later dataset aborts the same transaction, including earlier helper writes.
- Packslip Details is written to the separate archive and current-snapshot tables added in the prior migration. It does not write to or reinterpret `private.weighbridge_under_loading`. A newly imported Packslip file replaces the current Packslip snapshot transactionally while preserving older source files/rows.
- Trade/Non-Trade is archived as supplementary invoice-keyed source data only; this function does not add its Qty to Cement or overwrite Cement invoice values.
- Both source datasets use SHA-256 idempotency locks. Packslip matching keys normalize case and whitespace; the source Packslip number is retained.
- The RPC is `SECURITY DEFINER` only because it must atomically write private tables and invoke existing privileged import helpers; it explicitly verifies the active profile role using `auth.uid()`, fixes its search path, revokes execution from PUBLIC/anon/service_role, and grants only authenticated execution.
- A follow-up source correction removed an unused numeric-to-integer assignment in Packslip period aggregation.
- Commits: RPC `b98f4fe3b4efabf70b011497f9e21d60228285e3`; correction `99e551db7c9945d819f88f879e8478e1202ce4bf`.
- NOT applied to staging or production. No database rows, tables, or reports were changed. Before application, still required: review SQL end-to-end, run staging-only rollback/commit tests with synthetic payloads, inspect Supabase security advisors, then implement the combined UI payload builder and single Save to Cloud action.

- Follow-up hardening: when Cement and Trade/Non-Trade are both selected, the RPC now requires equal row counts and a one-to-one invoice-key match before saving. It supplements only blank mapped Cement operational fields from the matching Trade row; Cement invoice date, dispatch date, product code, quantity and nonblank mapped fields remain authoritative. Original Cement `source_payload` remains unchanged in its source archive. Empty batch objects are rejected. Follow-up commits: `0906bafa8d29307fbcd09813cf2a815f5cde05db`, `9f21ea2f05e4d68c3ae256379f7cb6346ab3fa77`, `ffcca865e64525765ec32a905bd468179f06c00c`, `44994b40ae58d5724d1f959fbbe9d82dbce4aa08`.

- Additional SQL review fix: Trade/Non-Trade invoice identity now normalizes non-breaking spaces consistently with the existing browser invoice-key helper and rejects duplicate normalized invoice numbers before archive insertion. Commit: `afbde104625463280374c5b2a5e8e2bca7e142bf`.
