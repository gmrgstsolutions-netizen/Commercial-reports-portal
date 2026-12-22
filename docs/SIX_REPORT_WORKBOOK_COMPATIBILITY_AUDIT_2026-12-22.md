# Six-report workbook compatibility audit — 22-Dec-2026

**Branch:** `feature/six-report-upload-on-source-import-2026-12-22`  
**Base:** `source-import/starter-portal-2026-11-21`  
**Scope:** Read-only comparison of the portal parser with the supplied v4.14 helper material and the 21-Dec-2026 ERP download diagnostics. No Production writes.

## Confirmed ERP export evidence

The 21-Dec diagnostic run successfully downloaded the first four workbooks for 20–21 Dec:
- Cement Dispatch: 261 rows
- Clinker Dispatch: 74 rows
- Under Loading: 13 rows
- Trade / Non-Trade: 261 rows

The same run did not validate the last two:
- **Cancelled Invoices:** although the ERP ReportType control displayed `ReversedInvoice`, the workbook headings were the ordinary dispatch set: `OANo, Dispatchdate, Invno, Itemcode, Qty, Invoiceamount, saleschannel, Packslipno, Transporter, TransporterName, warehouse, DistrictName, StateName`. There was no cancellation-specific `InvoiceType` column. The helper diagnostic rejected the workbook, correctly preventing ordinary dispatch invoices from being recorded as cancellations.
- **Scrap Sales:** although the report title identified `ReportType: SCRAP / Invoice Wise GST`, the workbook body again contained ordinary dispatch headings and rows. The expected invoice-wise GST fields `CustomerCode`, `VehicleNo`, `Warehosue`, `BasicValue`, `GST`, and `Totalvalue` were absent. The diagnostic parser rejected the workbook.

## Portal safeguards

The portal parser intentionally retains the strict safeguards:
- Cancelled Invoices requires cancellation-specific `InvoiceType`, invoice number and invoice date columns. It does not infer cancellations from ordinary `InvNo / Dispatchdate` rows.
- Scrap Sales requires both the Scrap Invoice Wise GST report identity and its invoice-wise GST field signature. A generic Dispatch export is not treated as Scrap Sales merely because the ERP report selector says `SCRAP`.
- All six workbooks must parse and pass validation before the first Production RPC begins. Therefore these two malformed/misidentified exports block the complete six-file action before any write.
- The user-facing upload fields now explain the required Cancelled and Scrap workbook signatures.

## Source-parity finding

The retrieved v4.14 `direct_cloud_upload.py` base parser's Scrap branch checks only the generic invoice/date/item/quantity fields and treats GST/financial columns as optional. Its Cancelled branch accepts broad invoice/date aliases and reads `InvoiceType` as optional. That base parser is more permissive than the later v4.14.6 diagnostic validation observed in the 21-Dec logs.

The portal deliberately follows the safer, later validation behavior for these two high-risk datasets rather than reproducing the permissive base-parser behavior. This avoids misclassifying ordinary Dispatch data as cancelled invoices or scrap sales. This is a deliberate safety deviation, not an accidental parser mismatch.

## Required next ERP-side evidence

Before a Production six-file upload can be approved, obtain corrected exports where:
1. Cancelled Invoices contains actual cancellation-specific invoice type, invoice number and invoice date headings/rows.
2. Scrap Sales contains the actual invoice-wise GST columns, including customer, vehicle, warehouse, basic value, GST and total value.

Do not weaken these checks or upload the current generic Dispatch-layout files into the Cancelled or Scrap RPCs. No sample data was fabricated and no Production data was written.

## Follow-up: ERP aggregate GST heading alias — 22-Dec-2026

The user supplied a Scrap Invoice Wise GST sample whose title identifies `SCRAP / Invoice Wise GST Details` and whose headings include `InvNo`, `InvoiceDate`, `ItemCode`, `CustomerCode`, `CustomerName`, `VehicleNo`, `Warehosue`, `Quantity`, `BasicValue`, `CGST`, `SGST`, `IGST`, `Tax`, and `Totalvalue`. The data sample therefore satisfies the required business signature, but the portal previously required an aggregate column literally named `GST`. This was an alias mismatch: the sample uses `Tax` for the aggregate tax amount while separately supplying the component tax columns.

The parser now accepts either `GST` or `Tax` as the aggregate GST/tax heading and maps that column to the existing `tax` field. All other required headings and the SCRAP Invoice Wise GST title check remain mandatory. The strict rejection of ordinary Dispatch layouts is unchanged. No Production database, RPC, permission, or live upload behavior was changed by this source-only correction.

**Validation boundary:** The supplied excerpt demonstrates the expected heading names and two sample rows, but it is not the original workbook binary. The full Excel sheet layout, title-cell placement, row offsets, and data typing still require validation against the actual workbook. Build validation is also required before merge/deployment.

## Validation boundary

The feature branch build check validates compilation only. This audit validates the observed parser contract against the available diagnostic evidence; it is not a live ERP export test or a Production upload test.


## Direct inspection of the supplied six-worksheet workbook — 22-Dec-2026

The actual attachment All Six upload files-different sheets.xlsx was opened and inspected, superseding the earlier excerpt-only validation boundary above. It contains these worksheet/report pairs:

- Cement — title ReportType: CEM; 3,325 data rows; headers include InvNo, Dispatchdate, ItemCode and Qty.
- clinker — title ReportType: CLN; 952 data rows; headers include InvoiceNo, InvoiceDate, ItemCode, Qty, psh_vehicleno and psh_carriercode.
- Scrap — title ReportType: SCRAP / Invoice Wise GST; 2 data rows; includes CustomerCode, VehicleNo, Warehosue, BasicValue, CGST, SGST, IGST, Tax and Totalvalue. Tax is the aggregate GST alias already supported by the parser.
- Cancelled — title ReportType: ReversedInvoice; 6 data rows; includes InvoiceType, Invoicedate and Invoiceno.
- Under Loading — Packslip Details title; 23 data rows; includes Packslipno, Packslipdate, Truckno, Qty, itemcode, StateName and Districtname.
- Trade  Non-Trade — ItemwiseTradeNonTradedispatch title; 3,325 data rows; includes Invno, Dispatchdate, Itemcode and Qty.

Cement and Trade/Non-Trade each contain 3,325 nonblank, unique invoice numbers. Their invoice sets match exactly: no Cement-only or Trade-only invoice keys were found. The supplied workbook therefore passes the invoice-set relationship check at source-inspection level. This is not a browser parser execution or Production upload test.

The source branch now supports selecting this as one workbook. Each sheet is identified using the expected report-title signature plus its report-specific column headings for the four dispatch/enrichment sheets; Scrap and Cancelled retain their strict report-specific checks. All six parsers must succeed before the combined-workbook upload is enabled. The existing individual-file upload path remains available.

No rows from the attachment were uploaded. No Production database/RPC/permissions, live portal deployment, APK, Import Helper, or scheduled task was changed. A successful build and subsequent approved merge/deployment are still required.
