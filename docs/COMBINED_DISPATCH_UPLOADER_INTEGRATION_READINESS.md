# Combined Dispatch Uploader — Integration Readiness Review

Date: 14-Dec-2026  
Branch: `feature/legacy-dispatch-weighbridge-rebuild`  
Scope: feature-branch source review only. No database migration was applied and no data was written.

## Decision

The atomic database function is not yet safe to connect to the portal UI. The existing Cement and Clinker parsers are reusable, but Trade/Non-Trade and Packslip Details require explicit normalized adapters. The current portal must not call the combined RPC until those adapters and the staging migration are tested together.

## Existing UI findings

### Cement

Source: `starter/andhra-cements-portal/src/CementDispatchUpload.jsx`

- Finds a worksheet containing `InvNo`, `Dispatchdate`, and `ItemCode`; then requires `Qty`.
- Rejects duplicate invoice keys within the workbook.
- Preserves the original row as `source_payload`.
- Existing upload payload already contains the normalized keys required by `save_cement_dispatch_import`: `invoice_no`, `dispatch_date`, `product_code`, `qty`, `source_row_number`, and source metadata.
- Its existing standalone RPC is not the combined transaction and must not be used by the new one-button workflow.

### Clinker

Source: `starter/andhra-cements-portal/src/ClinkerDispatchUpload.jsx`

- Requires the full established Clinker source header set, not merely the six identifying headers.
- Enforces `ItemCode = CLN`, positive Qty, InvoiceDate, Shippeddate, vehicle number, carrier code, and unique invoice numbers.
- Its cloud payload already separates `invoice_date` from `dispatch_date` and preserves the original row.
- The combined adapter must preserve that exact payload and pass it to the existing Clinker helper without changing the established date semantics.

### Trade / Non-Trade

Sources:
- `starter/andhra-cements-portal/src/CementTradeReconciliation.jsx`
- `starter/andhra-cements-portal/src/dispatch/reconcileInvoiceRows.js`

- Current screen is preview/export only; it does not save to the cloud.
- Reconciliation requires both Cement and Trade/Non-Trade workbooks and validates invoice number, date, item code and positive Qty.
- Cement remains authoritative. The reconciler fills blank shared fields only and retains supplementary-only columns in the export.
- The combined RPC's Trade/Non-Trade archive expects normalized row properties: `invoice_no`, `source_row_number`, `source_payload`, with optional `dispatch_date`, `qty`, and `sales_channel`.
- The combined RPC currently supplements only the explicitly mapped operational fields (customer, warehouse, sales channel, OA, packslip, vehicle, state, district, transporter code/name). Supplementary-only columns remain preserved in `source_payload`; they are not projected into the legacy operational invoice row.
- The adapter must map the actual source header variants to these fields and preserve the complete original Trade/Non-Trade row. It must use normalized invoice keys consistent with `normalizeInvoiceKey`, including non-breaking spaces and whitespace handling.
- When both files are selected, the current business rule is one-to-one invoice matching. A mismatched count, duplicate, or unmatched invoice must block the whole batch before the save button is enabled.

### Packslip Details / Under Loading

- No dedicated `UnderLoadingUpload.jsx` component currently exists.
- Supplied workbook headers are: `Statename, Districtname, Packslipno, Packslipdate, Truckno, OrderNo, Orderdate, Customercode, Customername, City, Qty, itemcode, carriercode, Carriername, Packslipstatus`.
- The adapter must normalize these to `state_name`, `district_name`, `packslip_no`, `packslip_date`, `truck_no`, `order_no`, `order_date`, `customer_code`, `customer_name`, `city`, `qty`, `item_code`, `carrier_code`, `carrier_name`, and `packslip_status`.
- Packslip number is the identity. Normalize whitespace/case for matching while preserving the original value and full source payload. Truck number is a secondary verification only.
- Blank customer/city values must not invalidate otherwise valid rows. Qty must be positive and retain source decimal precision.
- This dataset must stay separate from weighbridge pending/outside-gate tables. The current snapshot may be replaced transactionally, while each source workbook and row remains archived.

## Main navigation integration

Source: `starter/andhra-cements-portal/src/main.jsx`

- Dispatch uploads are rendered under the Dispatch Reports workspace and gated by `canUploadDispatch`.
- Current options are Cement, Cement + Trade/Non-Trade reconciliation, Clinker, and admin-only Cancelled Invoices.
- The combined uploader should replace the separate Cement and Clinker entry points with one `Upload Dispatch Reports` option for authorized dispatch uploaders/admins, while retaining the reconciliation utility only if it remains useful as a separate preview tool.
- The single save action must invoke only `save_combined_dispatch_import`. It must not chain the existing Cement and Clinker standalone RPCs.
- Read-only preview must disable the save action regardless of role.

## Database migration review gates

Before staging application:
1. Verify both migrations exist in the feature branch and inspect the full SQL as a pair.
2. Verify helper function signatures and JSON key contracts for `save_cement_dispatch_import` and `save_clinker_dispatch_import`.
3. Verify the Trade/Non-Trade mapped keys against actual source headers and the reconciliation behavior.
4. Verify date-window enforcement for every selected dataset and reject malformed non-empty dates rather than allowing null dates to bypass the window.
5. Verify normalized invoice/Packslip uniqueness using the same normalization rules as the frontend.
6. Verify current Packslip snapshot replacement is transactional and concurrent uploads serialize without deleting historical archives.
7. Apply to staging only after review; then run successful, duplicate-file, duplicate-key, date-window, and forced-failure rollback tests.

## Acceptance tests for the one-button workflow

- Cement only; Clinker only; Packslip only; Trade/Non-Trade only.
- Cement + Trade/Non-Trade with complete one-to-one invoice matches.
- Multiple selected datasets saved in one RPC transaction.
- One invalid row in any selected workbook blocks the entire batch.
- A forced failure in a later dataset leaves no earlier dataset writes behind.
- Exact file re-upload is idempotent and reports the duplicate per dataset.
- Cement Qty/date/product and nonblank operational values remain authoritative.
- Trade/Non-Trade never adds a second dispatch quantity.
- Packslip snapshot replacement does not touch weighbridge pending/outside-gate data.
- India-local uploader date window is enforced server-side.
- The 30-minute recurring upload process is not interrupted; concurrent Packslip snapshot saves serialize.
- All results show per-dataset file name, submitted rows, archived rows, inserted/updated rows, duplicate status, and errors.

## Safety status

- Production database: untouched; do not apply these migrations without separate explicit approval.
- Staging database: no migration or import was applied as part of this review.
- Existing portal/data: unchanged.
- Feature branch only.
