# Dispatch report preview after upload — 2026-12-22

## Requirement
After a successful Dispatch upload, automatically open the Dispatch Reports view and show the refreshed Product-wise Dispatch report using the existing Android-style report layout.

## Implementation
- Admin upload success refreshes Dispatch and Scrap reports, then navigates to Dispatch Reports.
- Uploader upload success refreshes Dispatch, then navigates to Dispatch Reports.
- The preview is rendered by the existing `CommercialReportLayout` Product-wise Dispatch layout, with the Under Loading snapshot upload time shown beside the report date when available. It includes product rows, OPC/PPC subtotals, cement Grand Total, Clinker, Under Loading snapshot (when available for the current report date), carrier codes, truck counts, and Shift Incharge.
- No database schema, RPC, upload parser, validation, duplicate detection, permissions, or Production data behavior changed.
- Upload workflow and existing report calculations remain unchanged.

## Verification
- Source change committed to `source-import/starter-portal-2026-11-21`.
- GitHub Actions build/deployment must complete successfully before the change is considered live.
- Signed-in post-upload browser verification remains pending.

## WhatsApp image-copy action — 2026-12-22

- Added a **Copy report image** action beside Download Excel on the Dispatch Reports preview.
- The action captures the complete rendered report preview as a high-resolution PNG and writes it to the system clipboard; the user can paste it into a WhatsApp chat as an image.
- Copy is user-initiated and does not send messages or contact recipients automatically.
- Uses the browser Clipboard API and requires a supported browser, clipboard permission, and the secure HTTPS portal.
- No WhatsApp API integration, recipient list, Supabase schema/RPC, report data, or upload validation changed.

## Android-format correction — 2026-12-22

- Corrected the Dispatch image capture to use the same four-column report structure as the Android Product-wise Dispatch renderer, rather than the portal card presentation.
- Dispatch section: Product, On Date, MTD, YTD; OPC and PPC subtotals; red-highlighted Grand Total and Clinker rows.
- Under Loading section: Product, Qty, No. of Trucks, Carrier Code; OPC/PPC subtotals; Cement Total and CLN rows; separate Shift Incharge row.
- The copied report uses Times New Roman and the Android report's compact bordered-table presentation.
- The report image wrapper contains only the report itself; the portal toolbar and helper text are excluded.
- Production data, report RPCs, upload rules, access permissions, APK package, and scheduled Import Helper were not changed.
- Build/deployment verification is tracked in GitHub Actions; the correction is not considered live until the latest deployment succeeds.

## APK report-preview rollout — all report families — 2026-12-22

The Android source-of-truth report selector contains these 17 report keys:
- Dispatch: product, clinker_customer, transporter_dispatch, transporter_day_wise, under_loading, monthly_yearly, state, trade, invoice.
- Scrap: scrap, scrap_invoice.
- Weighbridge: weighbridge, weighbridge_transaction, weighbridge_raw_material.
- Packing Plant: packing_bags, daily_stoppage, attendance_register.

Portal rollout work in this batch:
- Shared APK-inspired serif typography, bordered cells, dark navy headers, highlighted subtotal/state rows and yellow/red grand-total treatment is applied to the commercial report capture surface.
- The same Copy report image action is now available on Dispatch, Weighbridge and Scrap report previews.
- Image capture now measures the report's scroll dimensions so wide and long report tables are not intentionally reduced to the visible viewport.
- Packing Bags Stock Statement has its own report-only image capture target and Copy report image action.
- Packing Plant Performance/Stoppage and Packer/Attendance report workspaces expose image-copy actions without forcing the generic commercial-report skin onto their interactive components.
- State/District Dispatch now follows the APK sequence: state subtotal, district details, grand total, product details, product grand total and clinker summary.
- Under Loading now highlights district subtotals, state subtotals and grand total separately, matching the APK's grouped report treatment.

Important parity boundary:
- The 17 APK report keys are the complete target inventory, not a claim that every web report has already passed visual parity testing.
- Weighbridge Consolidated, transaction pagination, the APK's full daily stoppage table and the employee-by-date Attendance Register matrix still require direct side-by-side validation against the APK renderer and representative report data.
- Packing Plant workspaces include additional web-only reports; their image-copy actions capture the currently selected workspace view. They are not asserted to be byte-for-byte identical to the APK report bitmap yet.
- No production data, Supabase schema/RPC/permissions, APK package, or 30-minute Import Helper configuration was changed.

## Additional APK parity pass — 2026-12-22

- Clinker Customer and Transporter Dispatch previews now include the APK title, report date and financial-year bands; Clinker Customer also shows the shift-incharge sign-off when supplied.
- Scrap Summary and Scrap Invoice previews now show their APK title and period/date bands.
- Transporter Day-wise includes its APK title/date bands and uses the APK yellow state subtotal and sky-blue grand total.
- Trade / Non-Trade uses the APK pale-yellow state and period/grand total highlights.
- Weighbridge Raw Materials and Transaction-wise previews now show their APK report title rows.
- Packing Bags Stock Statement now uses the APK's single 15-column header (Sl. No., Item Code, Description, UOM, Opening, Receipts OD/MTD/YTD, Consumption OD/MTD/YTD, Damages OD/MTD/YTD, Closing); the explanatory portal note is outside the copied report image.
- Daily Stoppage Report now uses the APK's 10-column order, asset section rows, day-level row spans, and unallocated-dispatch note.
- Attendance Register now uses the APK's employee/date matrix with Present Days and Total Duties summary columns; portal-only overtime metrics remain available elsewhere in the workspace, not in this APK-style report table.
- Copy report image remains enabled for Dispatch, Weighbridge, Scrap and Packing Bags Stock Statement report-only surfaces. Packing Plant stoppage/attendance preview copy controls are intentionally not advertised until their capture target can be isolated from the surrounding interactive workspace.
- Excel exports remain separate export implementations; this parity pass is specifically for on-screen preview and report-image presentation, not a claim that every workbook has been fully reworked to APK CSV/image layout.


## Compact APK-style report presentation
- Follow-up visual-density pass: report previews and image-capture areas now fit the available container width instead of expanding to intrinsic max-content table widths.
- Table headings and cells use tighter padding and slightly smaller readable type, with wrapping for long labels; all original columns, values, report order, totals and highlight colours are retained.
- Packing stock and attendance tables are constrained to the report width. Stoppage and attendance tables also use tighter row spacing.
- Wide tables remain horizontally scrollable within the report container if their content genuinely needs more room; the full data is not hidden or removed.


## Daily Stoppage Report restored to portal format
- Reverted the APK-specific Daily Stoppage preview layout only; it now uses the portal's 11-column structure: Stops Counter, Date, STOPs in a Day, Stop, Start, Duration, Reason, Category, Day Stoppage Hrs, Day Run.Hrs and Day Prod.(MT).
- Restored portal-style HH:MM duration presentation, report heading and corporate table styling. Other APK-style Dispatch, Scrap, Weighbridge and Packing Plant reports remain unchanged.


## Compact on-screen report previews — follow-up correction
- Applied compact sizing directly to the authenticated report panels, not only the image/export capture wrapper.
- Report tables now use the available panel width with fixed table layout and wrapping for long headings and text values, preventing intrinsic no-wrap content from widening the page.
- Tightened table cell padding and font sizes; all report columns, source values, totals, and highlight rows are retained.
- Packing Bags and Attendance Register tables are also constrained to the available width. Daily Stoppage keeps its portal-specific 11-column layout and styling.
- Wide content can still be inspected within its own report scroll area; it no longer expands the full page.
- This is a presentation-only change. No Production data, database schema/RPC/permissions, upload rules, APK package, or scheduled Import Helper settings were changed.
