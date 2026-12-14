# Combined Dispatch Upload — V1 Implementation Contract

**Branch:** `feature/legacy-dispatch-weighbridge-rebuild`  
**Environment:** staging only  
**Status:** implementation contract; no database or production changes made.

## User-facing workflow

One page titled **Upload Dispatch Reports** with four independent file selectors:

1. Cement Dispatch
2. Clinker Dispatch
3. Under Loading — Packslip Details workbook
4. Trade / Non-Trade invoice-wise details

Any non-empty combination may be selected. The page validates every selected workbook in full, shows a per-file summary and row-level issues, and exposes exactly one **Save to Cloud** action. Unselected datasets are not submitted. Clear Selection resets every selected file and preview. The Shift Incharge and 15-minute inactivity notice remain visible in the authenticated workspace.

## Atomicity contract

The browser must make exactly one RPC call: `save_dispatch_upload_batch(p_batch jsonb)`.

The RPC must execute all selected dataset writes in the same PostgreSQL transaction. It must not catch and suppress a dataset exception. Any validation, permission, date-window, duplicate-file, or persistence error aborts the entire transaction. Do not chain independent browser RPC calls.

Each dataset import function must be refactored into a private transaction-local helper, or its existing body safely incorporated into the orchestrator. Avoid calling public SECURITY DEFINER endpoints from a second SECURITY DEFINER function without revalidating the authenticated profile and explicit dataset permissions.

The batch RPC must:
- Require an active authenticated profile.
- Permit `admin`, `dispatch_uploader`, or `uploader` for dispatch datasets; restrict Trade/Non-Trade visibility and writes to the approved uploader/admin roles.
- Enforce the India-local date window (today through previous three days) server-side for non-admin dispatch rows. Admin date exceptions must be explicit and audited.
- Validate every selected dataset before any write.
- Preserve per-file SHA-256, filename, worksheet, source headers, source row numbers and full original row JSON.
- Serialize identical file submissions and make exact-file retries idempotent.
- Return one result object per selected dataset with source rows, accepted rows, saved rows, duplicates, reporting-date range and quantity totals.
- Keep all existing report-facing table contracts unchanged until report parity is proven.

## Cement Dispatch contract

- Required source columns: `InvNo`, `Dispatchdate`, `ItemCode`, `Qty`.
- One invoice per workbook; duplicate normalized invoice numbers block the whole batch.
- Quantity must be positive; preserve source numeric precision.
- Archive every original source column and source row.
- Cement values are authoritative for invoice/date/product/quantity. Supplementary Trade/Non-Trade fields may fill blanks only; they must never add a second quantity or overwrite nonblank Cement values.
- Existing legacy summary RPC accepts a narrower set of columns. Its narrow mapping must not be mistaken for complete source retention.
- Add server-side India date-window validation to the source-import path before it is called by the batch.

## Clinker Dispatch contract

- Keep the existing 22-column required-header validation and CLN-only rule.
- Require positive Qty, InvoiceDate, Shippeddate, vehicle and carrier.
- Keep InvoiceDate and Shippeddate distinct; dispatch reporting date remains the agreed dispatch date.
- Preserve all original source columns and the existing SHA-256 idempotency behavior.
- Apply the same transaction and batch rollback semantics as Cement.

## Under Loading — Packslip Details contract

- This is the dispatch Packslip Details workbook, not Weighbridge Pending / Outside Main Gate.
- Source headings: `Statename`, `Districtname`, `Packslipno`, `Packslipdate`, `Truckno`, `OrderNo`, `Orderdate`, `Customercode`, `Customername`, `City`, `Qty`, `itemcode`, `carriercode`, `Carriername`, `Packslipstatus`.
- Packslip Number is the primary identity. Normalize whitespace/case for matching but retain the original value and source row.
- Preserve decimal MT precision. Blank customer or city does not invalidate an otherwise valid row.
- Reconcile completed dispatch by Packslip Number; truck is a secondary verification only. If the packslip matches but truck differs, retain the row and flag the mismatch. Never match by truck alone.
- Keep the latest uploaded Under Loading snapshot/report behavior separate from completed dispatch history.
- Create a dedicated source-file archive and packslip snapshot storage; do not write these rows into `private.weighbridge_under_loading`.

## Trade / Non-Trade contract

- Match by normalized invoice number.
- Cement remains authoritative; supplementary columns fill blank Cement fields only.
- Never add or replace Cement Qty from Trade/Non-Trade rows.
- Report unmatched invoices, duplicate keys, conflicting nonblank values and fields enriched.
- Retain supplementary source rows and provenance so the reconciliation is auditable.
- The current reconciliation component is preview/export only; the existing `get_trade_non_dispatches` RPC is a report reader, not an import endpoint.

## UI / operational safeguards

- Show all rows are validated even if the preview displays only the first 25/30.
- Show report-date range, products, unique rows, duplicates, Cement/Clinker MT and Under Loading row count.
- Do not allow save while any selected file has validation errors.
- Disable Save while submitting; show per-file outcomes only after the single RPC succeeds.
- Clear selection without affecting previously saved data.
- Preserve the 30-minute recurring operational upload cadence; no table truncation or destructive snapshot replacement outside the specifically designed Under Loading snapshot transaction.
- Do not change old portal/APK, production Supabase, existing report data or historical reports.

## Known source-state blockers before activation

1. Current Cement and Clinker pages each expose independent Save actions.
2. Cement source-import RPC validates rows and archives source payload but does not enforce the India date window in its own definition.
3. Clinker source-import RPC enforces the India date window and archives all source rows.
4. Packslip Under Loading has no dedicated source-import contract yet; the existing Weighbridge Pending table is a different dataset.
5. Trade/Non-Trade has a reconciliation/export component but no supplementary source import store.
6. Attendance Excel is currently exposed only to Admin through the Packing Plant Registers upload component; do not silently broaden this permission until its parser and database write contract have been audited.
7. The 15-minute inactivity auto-sign-out behavior still needs a full source-level verification.

## Acceptance tests

- Cement only; Clinker only; Under Loading only; Trade/Non-Trade only.
- All four selected and saved in one RPC.
- Every valid combination of two and three selected datasets.
- Invalid row in each dataset causes zero writes across the whole batch.
- Duplicate normalized invoice / packslip keys reject the full batch.
- Exact same file re-upload returns idempotent duplicate result without duplicate writes.
- Same content under changed filename remains idempotent by SHA-256.
- Non-admin date before today-minus-three or after India today is rejected server-side.
- Cement enrichment never changes nonblank Cement fields or quantity.
- Packslip/truck mismatch is retained and flagged; truck-only match is rejected.
- Database failure during the final dataset rolls back earlier dataset writes.
- A concurrent scheduled upload does not lose rows or replace an unrelated snapshot.
- Verify reports against existing source data in staging before enabling the new page.

**No production migration or data write is authorized by this contract.**
