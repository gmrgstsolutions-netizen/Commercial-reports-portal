# APK-aligned report layouts and Excel exports — 22 December 2026

## Scope
This change is limited to portal presentation and client-side Excel generation on the current `source-import/starter-portal-2026-11-21` line. It does not call new RPCs or change database objects, report calculations, roles, access policies, imports, APK binaries, or scheduled uploads.

## Report layout
- Uses the report-specific Android-viewer-oriented component for Dispatch, Weighbridge and Scrap.
- Weighbridge completed rows are grouped into raw/material, cement, clinker and other categories so valid completed materials are not silently omitted.
- The consolidated Weighbridge view includes separate **UNDER UNLOADING & LOADING TRUCKS** and **TRUCKS TO BE REPORTED** sections when those datasets are present.
- Pending/status quantities use `dc_qty`, then `document_qty`, then `qty` as the display fallback; truck count uses the available truck-count field.
- Transporter-Day state subtotals use the yellow subtotal treatment and the report grand total uses the sky-blue treatment.
- Optional product fields remain visibly blank rather than inventing zero values when a field is absent from the report response.

## Excel exports
- Dispatch, Weighbridge, Scrap, Packing Plant performance/stoppage, and Packer/Attendance report screens export their rendered report tables.
- Workbook headings, section headings, table headings, column order, visible row order, totals, grouped headers and CSS-derived cell styles are copied from the displayed report.
- Only cells explicitly marked numeric by the report layout are converted to numbers. Invoice numbers, Pass Nos., RF codes, vehicle identifiers and other identifiers remain text to preserve leading zeroes.
- Packing Bags Stock Statement and Daily Stock Ledger retain their existing dedicated formatted exports.

## Reference and validation boundary
- Visual reference: user-provided `Screenshots.docx`, page 4 (Dispatch report layout) and the existing report-specific portal layout source.
- Build verification checks compilation only. Runtime acceptance still requires checking representative Dispatch, Weighbridge and Scrap reports and their downloaded workbooks against the Android viewer reference.
- No Staging project, Staging database, Vercel project, or Vercel deployment was used or changed.
- No Production database, portal deployment, traffic, APK, or 30-minute upload automation was changed.

## Report-date Shift Incharge
- Dispatch report loading also reads the existing `get_shift_incharge` RPC for the selected report date; failure to retrieve sign-off does not block the report itself.
- Dispatch and Weighbridge report views display the returned Shift Incharge line, and the Excel export includes it in the report metadata.
