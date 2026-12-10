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


## User-supplied workbook samples and verified field mappings

Reference: user pasted the header rows and representative data rows directly in chat on 2026-12-10. These samples establish column names and example formats, but not every workbook's complete validation or duplicate semantics. Preserve source values and treat identifiers as text.

### Dispatch workbooks

#### Cement Dispatch — `ReportType : CEM`

Columns (35):
`Billtostatename, Billtostatecode, InvNo, Dispatchdate, customercode, customername, Warehouse, ItemCode, Qty, HSNcode, saleschannel, Ownregion, OWNGSTNO, Partyregion, PartyGSTNo, TaxableValue, CGST, SGST, IGST, UGST, TotalTax, TotalValue, Transporter, VehicleNo, Shippingstate, CGST14, SGST14, IGST28, CGST9, SGST9, IGST18, CGST2.5, SGST2.5, IGST5`.

- Sample report range: 09-12-2026 to 10-12-2026; `Dispatchdate` values are ISO `YYYY-MM-DD`.
- Invoice key candidate: `InvNo`; retain customer, item, sales channel, GST, transporter and vehicle fields.
- Sample item codes include `PPCH` and `PPCB`; sales channels include `GODOWN`, `DLR`, and `INS`.
- GODOWN rows can have blank customer code/name. Blank warehouse and whitespace-only values are also present.
- Normalize non-breaking spaces and trim excess whitespace for matching/display, without changing identifiers or numeric precision.
- Quantity unit was not explicitly confirmed in the sample; do not hard-code a unit until confirmed.

#### Clinker Dispatch — `ReportType : CLN`

Columns (23):
`Invoicetype, CompanyCode, OrderNo, InvoiceNo, InvoiceDate, ItemCode, Qty, psh_vehicleno, psh_carriercode, Warehouse, OU, Destinationname, Mandalname, Districtname, StateName, Shippeddate, destination, Mandalcode, Districtcode, Statecode, Customercode, Customername`.

- `InvoiceNo` is the invoice reference; `OrderNo` may repeat across invoices and is not by itself a duplicate key.
- `InvoiceDate` and `Shippeddate` are shown as `DD-MM-YYYY`; retain both separately.
- `ItemCode` is `CLN`. User explicitly confirmed `Qty` is in MT.
- `Warehouse` may be blank; names may contain repeated spaces.

#### Under Loading — Dispatch Packslip Details

Columns (16):
`Statename, Districtname, Packslipno, Packslipdate, Truckno, OrderNo, Orderdate, Customercode, Customername, City, Qty, itemcode, carriercode, Carriername, Packslipstatus`.

- `Packslipdate` and `Orderdate` are shown as `YYYY-MM-DD`.
- `Packslipno` is the packslip reference. A repeated `OrderNo` is expected and must not alone trigger duplicate removal.
- Sample status is `Allocated`; sample item codes include `OPC53H` and `OPC53B`.
- Customer, city and transporter fields can contain repeated spaces; some fields may be blank.
- Quantity unit was not explicitly confirmed in the sample.

#### Trade / Non-Trade — ItemwiseTradeNonTradedispatch

Columns (14):
`OANo, Dispatchdate, Invno, Itemcode, Qty, Invoiceamount, saleschannel, Packslipno, Transporter, TransporterName, warehouse, DistrictName, StateName`.

- `Dispatchdate` is shown as `DD-MM-YYYY`.
- Keep `OANo`, `Invno` and `Packslipno` as separate identifiers.
- Sample item codes include `PPCSUPERL`, `OPC53H`, and `PPCH`; sample sales channel is `GODOWN`.
- Quantity unit was not explicitly confirmed in the sample.
- Do not assume that every row is additive to Cement Dispatch: overlap/reconciliation rules between invoice sources must be established before totals are calculated or records are saved.

#### Admin-only invoice reference files

Two distinct files share the same three data columns but have different report types and purposes:

- Cancelled invoices: `ReportType : ReversedInvoice`
- Scrap sales invoices: `ReportType : SCRAP`

Columns: `InvoiceType, Invoicedate, Invoiceno`. Sample date format is `YYYY-MM-DD`. These are admin-only upload inputs, kept separate from ordinary uploader dispatch uploads. Preserve report type as part of record identity; the same sample invoice reference appeared in both examples and must not cause the two file types to be conflated. Their precise effect on dispatch totals and scrap reporting must follow the existing portal/business rules; do not infer automatic exclusion until confirmed.

### Weighbridge workbooks

#### Review Report — Datewise Report / completed weighments

Business columns (21):
`Pass No, RFCODE, Vehicle No, DCNO, DC Date, DC Qty, Material, From Place, To Place, Transportor, supplier, Weigh Type, shift, Fst Wgt, Fst Date, Fst Time, Snd Wgt, Snd Date, Snd Time, Net Weight, Time_diff`.

- A report-level `Date:` (sample `09-12-2026`) is separate from each record's first/second weighment dates.
- Sample date format is `DD-MM-YYYY`; times are `HH:MM:SS`; `Time_diff` is a duration.
- Keep pass number, RF code, vehicle and DC number as text identifiers; preserve decimal precision in weights and quantities.
- A first weighment may occur on the previous day while the second weighment is on the report date.
- Sample `Weigh Type` is `External`; preserve the existing business mapping for External, Cement, Clinker and outgoing/Scrap.
- Pasted table alignment is irregular; actual parser must bind by normalized header names / verified source positions, not markdown visual spacing.

Candidate backend: `save_weighbridge_completed(p_rows, p_source_file)`. Confirm the full row mapping and stable `line_key` construction before use.

#### Pending Report — Trucks Under Loading

Columns (24):
`Date, Pass No, RFCODE, Vehicle No, PONo, LRNo, LR Date, DCNO, DC Date, DC Qty, Material, From Place, To Place, Transportor, supplier, Weigh Type, shift, Fst Wgt, Fst Date, Fst Time, Net Weight, Inv NO, Inv Date, Inv Qty`.

- Sample dates use `DD-MM-YYYY`; time uses `HH:MM:SS`.
- This is a first-weighment-only/pending dataset; there is no second weighment.
- Preserve leading zeroes in `PONo`, `LRNo`, `DCNO`, and `Inv NO` by treating identifiers as text.
- Blank `To Place` values are valid. Keep `DC Qty`, `Fst Wgt`, `Net Weight`, and `Inv Qty` as separate numeric fields; do not recompute or substitute one for another.
- In supplied examples, `Net Weight` equals `Fst Wgt`, but retain the supplied field rather than assuming equality.
- User's existing workflow defines this as the replaceable Trucks Under Loading snapshot.

Candidate backend: `replace_weighbridge_snapshot('under_loading', p_rows, p_source_file)`. It replaces the current snapshot; the UI must show the affected dataset and record count and require a separate explicit confirmation.

#### Card Issue Details — Outside Main Gate

Columns (9):
`Date, RF CODE, Vehicle No, Material, From Place, To Place, Transportor, Supplier, Inv.weight`.

- Sample date format is `DD-MM-YYYY`.
- `RF CODE` and `Vehicle No` are text identifiers.
- `To Place` may be blank. `Inv.weight = 0` is present in all supplied examples and must be accepted as a valid value.
- This is the Outside Main Gate / card-issue snapshot, distinct from completed and pending weighments.

Candidate backend: `replace_weighbridge_snapshot('outside_gate', p_rows, p_source_file)`. It replaces the current snapshot. The verified function excludes vehicles already present in the under-loading snapshot; retain and surface this reconciliation in the preview.

### Required parser and preview safeguards

1. Support header normalization for case, surrounding/repeated whitespace and non-breaking spaces, while retaining original source headers for diagnostics.
2. Parse dates using the formats evidenced for each workbook; reject ambiguous/unparseable dates with row-level errors rather than silently swapping day and month.
3. Preserve identifiers as strings, including leading zeroes; preserve decimal values without premature rounding.
4. Accept legitimate blanks and zero values identified above.
5. Preview each dataset separately and also show combined counts, date ranges, duplicates, invalid rows and cross-file overlaps. Do not count the same dispatch twice merely because it appears in multiple source files.
6. Keep ordinary Dispatch uploads separate from admin-only Cancelled Invoice and Scrap Sales Invoice uploads.
7. Do not implement unconfirmed cancellation effects, dispatch quantity units, cross-source deduplication keys or scrap accounting rules by guesswork.
8. No production RPC is to be called during file selection, parsing or preview. Only the explicit final confirmation may call the appropriate existing RPC after all mappings and semantics are verified.


#### Confirmed dispatch quantity units (user confirmation, 2026-12-10)

The user explicitly confirmed that all four dispatch workbook quantity columns are in metric tonnes (MT):
- Cement Dispatch: `Qty` = MT
- Clinker Dispatch: `Qty` = MT
- Under Loading Packslip Details: `Qty` = MT
- Trade / Non-Trade: `Qty` = MT

All upload previews, validation summaries and dispatch quantity aggregations must label these quantities as MT and preserve source decimal precision. Do not infer whole-number quantities from the sample rows.
