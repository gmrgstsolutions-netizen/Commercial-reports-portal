# Andhra Cements Commercial Reports — Master Source of Truth

**Purpose:** This document is the durable requirements baseline for future development. Preserve these approved business rules, calculations, labels, layouts, and workflows when editing the portal, database functions, imports, exports, or Android viewer. Do not ask the user to repeat requirements already recorded here. If a new instruction conflicts with this document, follow the newest explicit user instruction and update this document in the same change.

**Repository:** `gmrgstsolutions-netizen/Commercial-reports-portal`  
**Working branch:** `feature/legacy-dispatch-weighbridge-rebuild`  
**Important:** A Git commit is source history, not a production deployment. Keep migrations, frontend changes, and this specification in sync. Never claim a live change is deployed unless deployment and runtime verification succeeded.

## 1. Non-negotiable maintenance and data rules

1. Preserve existing production data. Never truncate, delete, replace, or bulk-overwrite existing data unless the user explicitly approves the exact operation.
2. Upload preview must precede confirmation for report imports. Show selected filenames, allow clearing selected files, and show a clear success/failure result after submission.
3. Do not log the uploader out immediately after a successful upload.
4. Deduplicate append-style imports using stable business keys. For date-replacement imports, replace only the explicitly uploaded dates and only the target dataset.
5. Keep privileged credentials out of source control. Use environment variables for public configuration and deployment secrets for service-role keys/passwords/tokens.
6. Enforce authorization in Supabase/backend policies and functions, not only in frontend visibility.
7. Every lasting database change must have a timestamped SQL migration committed to this repository. Every lasting UI/layout change must be committed to the relevant source component and styles.
8. Keep a readable requirements record and implementation notes in this repository. Do not rely on chat history as the only specification.
9. Before changing an existing feature, inspect its current source and backend contract. Avoid replacing working modules with prototypes or unrelated starter code.
10. Run available tests/build checks and report precisely what was committed, applied to Supabase, deployed, and actually verified. These are separate statuses.

## 2. Portal login, roles, and session behavior

- Sign in with the existing account email and password; do not require a four-digit PIN setup, unlock, or re-entry flow.
- Provide a visible Logout button in the authenticated portal header. Logout must end the Supabase Auth session and clear local report/session selections.
- Admin users have an **All Reports** workspace that consolidates the available Dispatch, Weighbridge, Scrap, and Packing Plant report groups. The workspace must retain each module's existing server-side authorization and report-specific filters.
- Login requires a Report Type selection: **Dispatch Reports**, **Weighbridge Reports**, or **Packing Plant Reports**.
- Shift Incharge Name is mandatory where required by the upload workflow; retain the recorded shift-incharge identity with the upload/audit record.
- Auto sign-out after 15 minutes of inactivity.
- Admin and uploader access are role-controlled. Uploaders are restricted to current date through the previous three days for the applicable dispatch upload workflow. Admin-only maintenance/mapping/import actions remain admin-only.
- Uploaders must not be forced to sign out after upload.
- Apply the existing account and permission controls in the actual backend; do not weaken security for convenience.

## 3. Dispatch Reports — upload and calculation requirements

### Upload datasets
- Cement Dispatch
- Clinker Dispatch
- Under Loading
- Trade / Non-Trade invoice-wise details

Keep Dispatch and Weighbridge upload sections separate by Report Type. Cement and clinker dispatch lines are append/deduplicate imports. Under-loading allocations are replaced only for the uploaded dates. Trade/Non-Trade invoice-wise details remain a distinct dataset and report.

### Upload workflow
- Show preview and validation results before commit.
- Show the chosen filename(s), a Clear Selected Files action, and a clearly labelled Choose File control.
- Require explicit Confirm/Submit.
- Show upload success/failure and retain the screen after success.
- Admin-only mapping upload is keyed by invoice number (`Invno`) for district, OA, and packslip mappings.

### Product code mapping
| Code | Display product |
|---|---|
| OPC53B | OPC Bulk Cement |
| PPCB | PPC Bulk Cement |
| OPC53H | OPC Bag Cement |
| PPCH / PPCL | PPC Bag Cement |

### Dispatch report layouts and filters
- Product-wise dispatch: On-date, MTD, and YTD quantities.
- State/district report: use Shipping State and District, with DLR, DTR, GODOWN, INS, and MSP categories; show Dispatch Share %. Do not mix Under Loading into dispatch-share totals.
- Invoice-wise report: invoice-number filtering through transporter and the existing invoice detail fields.
- Month selector supports multiple months and Select All.
- Under-loading report heading must be exactly **UNDER LOADING**.
- Trade/Non-Trade report is invoice-wise; do not show an unspecified Customer field.
- Calculated reports must not duplicate source dispatch lines.

## 4. Weighbridge Reports — upload and report requirements

### Upload datasets and replacement behavior
- Completed trucks: append and deduplicate.
- First weighment / due second weighment: represents **Trucks Under Loading**; replace the relevant uploaded date scope.
- To-be-checked-in: represents **Outside Main Gate**; replace the relevant uploaded date scope and remove records matched by a completed one-weighment record according to the established matching key.
- Preview and validate before confirming upload. The previewed data must be saved to cloud and be available to the Android viewer.

### Weigh type mapping
| Source value | Report classification |
|---|---|
| External | Raw Material & Others |
| Cement | Cement |
| cln | Clinker |
| outgoing | Scrap |

Scrap is not a separate retained scrap table in the current agreed layout; preserve the report classification where required by the weighbridge report contract.

### Report labels and filters
- **Datewise Report**
- **Pending Report**
- **Card Issue Details**
- Raw-Materials report uses invoice-wise-style filters.
- Date range is optional: if From/To are supplied, filter by that range; otherwise default to the selected month.
- After Generate Report, place From/To, column filters, Search/Clear, then Refresh/Download/Share controls in that order.

## 5. Packing Plant Reports — production and time accounting

### Assets and nominal capacities
| Asset | Nominal capacity (TPH) | Approved operating target range (TPH) |
|---|---:|---:|
| Packer 1 | 120 | 95–102 |
| Packer 2 | 120 | 95–102 |
| Packer 3 | 240 | 130–140 |
| Bulk Loading | Existing configured capacity | 115–120 |

The target range is the approved operating TPH band. Dispatch data supplies production; do not ask operators to re-enter production in the Running Hours screen.

### Running-hours entry and daily balance
- The Production & Running Hours screen records **running hours only**. Remove the manual Production field.
- Production is derived from dispatch data.
- Adjust recorded running hours against dispatch-derived production and the asset's target TPH range. If calculated TPH is below the minimum, adjust running hours to the minimum boundary; if above the maximum, adjust to the maximum boundary; if already within range, retain recorded running hours.
- The resulting daily stoppage hours are the 24-hour day balance: `24:00 - adjusted running hours`.
- Preserve the recorded input values and make the adjusted/calculated values transparent; do not silently destroy original recorded values.
- The same adjusted daily values must feed Packing Plant Performance and Daily Stoppage reports so the reports reconcile.

### Stoppage entry and interval report
- Stoppage reasons are entered day-wise in the portal. Existing recorded running hours remain the starting input; remaining daily time is treated as stoppage time.
- No bulk-loading stoppage intervals are assumed unless entered/available.
- Automatic **Packer Cleaning** is a separate 30-minute Planned stoppage in each eligible A/B/C shift for Packers 1, 2, and 3 only; never generate it for Bulk Loading. It starts immediately after that packer's last qualifying running interval in the shift and must not overlap running time or another stoppage.
- C-shift cleaning occurs on the next calendar date, but remains attributed to the C shift's starting business date for daily totals. Display the actual next-calendar date on the cleaning row in both the portal and Excel; sort it after the preceding business-date intervals. Keep the daily summary totals grouped under the shift-start business date.
- Display Packer Cleaning's stoppage category as **Planned** in both portal and Excel, even if the underlying source category is stored as Process. For other stoppages, retain their actual category label (Mechanical, Electrical, Instrumentation, Operational, or Planned).
- Generate cleaning only where the shift has qualifying running time and eligible time for the full 30-minute entry. Do not invent cleaning for a shift with no qualifying run.
- Stoppage categories: Mechanical, Electrical, Instrumentation, Operational, Planned. Reason is mandatory for a manually entered stoppage.
- The Daily Stoppage report is interval-wise and grouped by asset (Packer 1, Bulk Loading, Packer 2, Packer 3).
- Exact approved column order:
  1. Stops Counter
  2. Date
  3. STOPs in a Day
  4. Stop
  5. Start
  6. Duration
  7. Reason for Stoppage
  8. Stoppage Category
  9. Day Stoppage Hrs
  10. Day Run.Hrs
  11. Day Prod.(MT)
- Show one row per stoppage interval. Show daily summary values only on the first interval row for each asset/date.
- Format interval duration, daily stoppage, and daily running time as HH:MM.
- Sum of individual interval durations for each asset/date must equal that asset/date's adjusted daily stoppage hours. Correct rounding residue in the final interval so the displayed intervals reconcile exactly.
- If historical data has only aggregate daily hours and no interval details, it is not possible to reconstruct real start/end times. Use a clearly identifiable balancing/aggregate row rather than inventing actual stop times.
- A 00:00–24:00 operating day is used. A stop may end at 24:00.

### Packing Plant Performance portal layout
- Keep the 17-column portal performance table compact to match the Excel export, using narrow quantity/time columns and reduced cell padding/font size.
- Wrap Running Hours and Stoppage Hours headings onto two lines rather than expanding the table.
- Display all portal TPH values to exactly two decimal places.

### Packing Plant Performance Excel export
- Keep the 17-column performance workbook compact for practical screen viewing and printing. Use narrow numeric columns and wrap the Running Hours / Stoppage Hours headings instead of widening every column.
- Format every TPH value (Packer 1, Packer 2, Packer 3, Bulk, and Total Dispatch) to exactly two decimal places.

### Shifts and daily production
- A shift: 06:00–14:00.
- B shift: 14:00–22:00.
- C shift: 22:00–06:00; attribute the C shift to its starting date and split the day boundary as 22:00–24:00 plus 00:00–06:00.
- G shift: 08:00–17:00, attendance only.
- Day-wise reports use 00:00–24:00.
- Report MT packed per shift. Utilization is calculated with OPC and PPC together for the asset unless the specific report expressly asks for grade-wise data.

## 6. Packing Plant attendance and registers

### Employee master
Upload columns: ID No, Name, Job, Mobile No. Map job aliases such as Packer, Loader, Helper, and Bulker to the approved employee categories:
- Packer Operator
- Loading Operator
- Bulk Loading Operator
- Belt Helper
- Packing PLC Operator
- Truck Loading Supervisor
- Shift Incharge

Use **Truck Loading Supervisor** (not Truck Loading Operator) as the approved category label.

### Attendance entry and rules
- Attendance entry uses Shift dropdown A/B/C/G and employee code/name search.
- Uploader cannot modify attendance after submission; Admin can correct it.
- No leave or weekly-off category is used in the current attendance logic; a person not marked present is absent.
- Double duty is counted when an employee attends multiple shifts; prevent duplicate entries for the same employee/shift/date.
- Festival/public holiday extra duty is eligible only if the employee has completed at least 7 working days in that month.
- Attendance register layout: one row per employee, date-wise columns, then Present Days and Total Duties.

## 7. Packing Bags Stock Statement

### Portal report presentation
- Present the Packing Bags Stock Statement as a branded report matching the Packing Plant Performance Report style.
- Show the Andhra Cements logo, company name, report title, report date, and April–March financial year in the report heading.
- Retain all 15 stock statement columns and the Grand Total row; group Receipts, Consumption, and Damages into OD/MTD/YTD subcolumns.
- Use compact column widths, wrapped headings, readable numeric alignment, and a highlighted Grand Total without changing any stock calculations or source data.

### Opening balances — 01-Apr-2026
| Bag type | Opening balance (NOS) |
|---|---:|
| OPC Yellow | 154 |
| OPC White | 0 |
| PPC Yellow | 12,324 |
| PPC White | 0 |
| PPC Laminated Yellow | 20,551 |
| **Total** | **33,029** |

### Consumption, damages, and balance
- Consumption basis: day-wise dispatch quantity × 20 bags per MT.
- OPC Yellow: OPC53H DLR/DTR/GODOWN dispatch.
- OPC White: OPC53H INS/MSP dispatch.
- PPC Yellow: corresponding PPC bag dispatch in DLR/DTR/GODOWN.
- PPC White: corresponding PPC bag dispatch in INS/MSP.
- PPC Laminated Yellow: PPC LMN dispatch.
- Damages: 0.04% of consumption for OPC/PPC standard bags; 0.10% for PPC laminated bags; round to whole NOS with no decimals.
- Datewise opening balance equals previous day's closing balance.
- Admin-only receipts.
- Uploaded consumption and damages data take precedence for every date they cover from 01-Apr-2026 onward. Do not assume uploaded actuals start only from 18-Nov-2026. Use calculation rules only where uploaded actual data does not cover the date, as defined by the approved import logic.
- Keep receipt, consumption, and damage records auditable; do not overwrite actual uploaded data with recalculated estimates.

### Known item master entries
| Bag type | Item code | Description |
|---|---|---|
| OPC Yellow | BG-PP-OPC53-Y | BAG PP WOVEN SACKS OPC 53 GRADE (YELLOW) |
| OPC White | BG-PP-NT-53 | BAG PP WOVEN SACKS OPC 53 GRADE NON TRADING WHITE BAG ONE SIDE PRITING |

Use the remaining approved PPC and laminated item master mappings already present in the source/database; do not guess missing codes.


- Packing Bags Stock Statement layout refinement: keep every numeric quantity on one line within its own cell (no wrapping into adjacent rows/columns); widen numeric columns as needed while retaining horizontal scrolling. Align the Andhra Cements logo at the left of the portal report heading and embed the same logo at the left of the Excel worksheet heading. Excel quantities must remain unwrapped and right-aligned with shrink-to-fit where needed.

## 8. Android viewer compatibility requirements

- Portal-uploaded and calculated cloud data must be available in the Android viewer.
- Dispatches — Transporter-wise: clinker transporter is `psh_carriercode`; cement transporter is Transporter. Normalize OWN, PST, PSTPL, RVT, SBT-K, SBTP, and SLT; hide Not Available.
- Weighbridge Raw-Materials report uses invoice-wise-style filters.
- Date range optional, with selected month as default when From/To are blank.
- Keep existing report layouts, filters, export/share actions, and admin permission behavior when adding new features.
- Admin viewer single-device restriction applies only to the admin viewer account. Uploaders/admin portal accounts may use multiple devices as already agreed.
- Preserve password reset/change and five-failed-attempt lockout requirements where implemented.
- Existing viewer visual preference: Times New Roman or Tahoma, 12 pt, no italics; subtotals and grand totals bold red; grand total highlighted yellow. Avoid making every button a large solid block.

## 9. Source-of-truth implementation map

- Frontend source: `starter/andhra-cements-portal/src/`
- Database migrations: `supabase/migrations/`
- Project/maintenance docs: `docs/`
- Packing Plant connected report UI: `PackingPlantReportsConnected.jsx`
- Packing Plant connected register UI: `PackingPlantRegistersConnected.jsx`
- Packing Plant upload UI: `PackingPlantConnected.jsx`
- Dispatch upload components: `CementDispatchUpload.jsx`, `ClinkerDispatchUpload.jsx`
- Shared portal shell and workflows: `main.jsx`, `CommercialReportLayout.jsx`, `style.css`
- Packing bag usage upload: `PackingBagUsageUpload.jsx`

The migration `202611300001_enforce_adjusted_stoppage_interval_totals.sql` is the committed database source for interval-to-day stoppage reconciliation. Keep it aligned with the live function and any future changes to the upstream adjusted stoppage calculation.

## 10. Change-control checklist for every future task

Before marking a task complete:
- [ ] Identify the affected module, source component, and database function/table.
- [ ] Preserve all existing records and unaffected report types.
- [ ] Update source code and add a migration for lasting DB logic changes.
- [ ] Update this master specification if a user-approved rule/layout/calculation changed or a new rule was added.
- [ ] Check that Performance, Daily Stoppage, and other dependent reports use the same calculation source where applicable.
- [ ] Check interval sums against daily stoppage totals and production against dispatch data.
- [ ] Verify date boundaries, financial-year boundaries, shift C rollover, and HH:MM formatting where relevant.
- [ ] Run build/tests and inspect the resulting report layout.
- [ ] State separately whether the change is committed, migrated to Supabase, deployed, and runtime-verified.

## 11. Known limitations / do not misrepresent

- This document records the agreed requirements; it does not assert that every feature is currently implemented or fully verified.
- Historical aggregate running-hour records without original intervals cannot provide authentic start/end timestamps.
- A source commit does not automatically deploy the separate live ChatGPT Site or apply a Supabase migration.
- Never fabricate a result, interval, transporter, mapping, or historical value to make a report appear complete.

## 12. Permanent implementation policy — no temporary or throwaway work

This is a mandatory project rule, not an optional preference:

1. **No temporary-only implementation.** Do not create a prototype, mock, demo-only screen, hard-coded sample, one-off SQL patch, temporary calculation, or chat-only workaround as the solution to an approved requirement.
2. **Finalized means permanently implemented.** A requirement is not considered completed/finalized until its working implementation is committed to the correct application source and, where applicable, a versioned Supabase migration. The source must be the implementation used by the real portal/report workflow, not an unused duplicate component.
3. **One authoritative calculation path.** Business calculations must live in shared, reusable production code/database functions. Dependent screens and reports must call the same authoritative logic rather than maintaining separate temporary copies.
4. **Keep source and live behavior aligned.** Apply the committed migration to the intended Supabase project and deploy the corresponding application build when deployment is part of the task. Verify the actual report/UI after application. A direct dashboard edit or ad-hoc SQL change is not a substitute for a committed migration.
5. **No premature completion claims.** If a change is committed but not migrated, deployed, or runtime-tested, state that exact status and leave it open. Do not call it finalized until the applicable steps pass.
6. **Preserve working functionality.** Permanent changes must extend or correct the existing production workflow without removing unaffected features, report layouts, or stored data.
7. **Update this document with the code.** Any approved new or changed rule must be reflected here in the same work item as its executable implementation.

The user has explicitly requested that this policy be followed for all future work on this project. Do not ask again whether a finalized requirement should be made permanent.

### Packing Bags Stock Statement portal cell sizing correction (30-Nov-2026)
- The report-specific table sizing must take precedence over the generic compact-report rules in the main portal stylesheet.
- Preserve a fixed 15-column layout with dedicated widths for serial, item code, description, UOM, and all quantity columns; keep every numeric quantity on one line, right-aligned, and clipped within its own cell rather than spilling into an adjacent cell or wrapping into another line.
- This is a portal-only presentation correction; the already-approved Excel column layout and all stock calculations/data remain unchanged.

### Packing Bags Stock Statement logo alignment (30-Nov-2026)
- In the portal report banner, anchor the Andhra Cements logo at the far-left edge, with the report heading immediately to its right. Enforce this layout on desktop and mobile, independent of generic report-title alignment rules. Excel logo placement remains unchanged.


### Packing Bags Stock Statement heading and column refinement (30-Nov-2026)
- Keep the Andhra Cements logo at the far left of the portal report banner.
- Center the company name, report title, and report-date/financial-year line within the available heading area to the right of the logo.
- Reduce Item Code, Opening Balance, and Closing columns to compact widths that still display their values.
- Increase each Receipts (OD/MTD/YTD), Consumption (OD/MTD/YTD), and Damages (OD/MTD/YTD) numeric column width so quantities remain fully visible on one line inside their own cells.
- Preserve all 15 columns, all stock values/calculations, right-aligned numeric quantities, and horizontal scrolling. This is a portal presentation-only change; Excel layout and data are unchanged.

- Follow-up refinement: reduce Opening Balance and Closing column widths from 68px to 62px each, retaining enough space for the displayed stock quantities; reduce the table minimum width by the corresponding 12px. Receipts, Consumption, and Damages column widths remain unchanged.


## 13. Portal navigation structure — approved (30-Nov-2026)

Use three primary workspace tabs throughout the authenticated portal:

1. **Reports** — all report viewing, date/filter controls, refresh, download, and share actions. Group report selectors by business area rather than creating a separate primary tab for every report.
2. **Master Data** — administrator-controlled reference data such as employee, holiday, stoppage-reason, item, transporter, district, and other approved mappings. Keep existing role permissions and backend authorization.
3. **Data Entry & Uploads** — operational user entry screens and validated file uploads, grouped by Dispatch, Weighbridge, Packing Plant, Attendance, and Packing Bags as applicable to the logged-in report type and role.

Implementation rules:
- Keep the existing Report Type login scope and account permissions; the three workspace tabs are navigation groups, not a change to access rights.
- Preserve existing report components, calculations, upload validation, data, and Supabase contracts while moving their navigation.
- Use compact secondary selectors within each workspace for individual reports or entry screens.
- Do not expose admin-only master data or receipt maintenance to uploaders.
- Do not display a navigation item as functional unless it leads to an implemented screen. Where a report type does not yet have a connected master-data or upload screen, state that clearly rather than showing a dead link.
- New and existing report modules must be grouped under Reports; master-data maintenance under Master Data; operational entries, imports, receipts, and upload history under Data Entry & Uploads.
- This is a permanent navigation refactor in the actual portal source; it must not alter stored records or report calculation logic.


### Data Entry & Uploads secondary tabs (01-Dec-2026)
- The Data Entry & Uploads workspace must show compact secondary tabs and display only the selected entry/upload module at a time; do not stack all forms on one screen.
- Dispatch Reports: separate **Cement Dispatch** and **Clinker Dispatch** upload tabs. Keep their existing upload validation, preview, confirmation, and save logic unchanged.
- Packing Plant Reports: separate **Running Hours & Stoppage**, **Attendance**, **Packing Bags Usage**, and administrator-only **Packing Bags Receipts** tabs. Hide the receipts tab from non-admin users and retain backend role checks.
- Initialize the selected secondary tab to the first applicable module when the report type changes or the user opens Data Entry & Uploads.
- Do not add tabs that point to unimplemented screens. Weighbridge upload remains unavailable until the permanent upload workflow is implemented and verified; do not present placeholder dataset tabs as working upload screens.
- This is a navigation-only change; it must not change upload data, report calculations, database records, or existing access rules.


### Packing Plant upload access restriction (01-Dec-2026)
- All Packing Plant upload tabs are administrator-only and must be hidden entirely for non-admin users, not merely disabled after opening.
- This includes Packing Bags Usage uploads in Data Entry & Uploads and the Bag Counting Upload and Packslip Timestamp Upload tabs within Packing Plant Registers.
- Packing Bags Receipts remains administrator-only. Keep non-upload operational entry tabs such as Running Hours & Stoppage and Attendance available according to their existing roles/permissions.
- Enforce the restriction in tab visibility and content rendering; do not rely only on client-side disabled controls. Preserve existing backend authorization and data.


### JSX stray-brace correction (01-Dec-2026)
- Remove unintended extra closing braces from the main Data Entry & Uploads navigation JSX and the Packing Plant Registers JSX fragment.
- These braces were being rendered as visible text in the portal UI. Keep JSX fragment/expression boundaries balanced and verify the production build after the correction.
- This is a presentation-only source correction; do not change permissions, report logic, or stored data.


### Shift-wise employee attendance Excel upload access (01-Dec-2026)
- The Shift-wise Employee Attendance screen may remain available to authorized users for the existing manual attendance entry workflow.
- The Attendance Excel Upload panel (file selection, preview, Confirm & Upload, replace-range action, and Clear File) is administrator-only and must be completely hidden from non-admin users.
- Enforce the same administrator-only restriction in the attendance file parsing and upload handlers; do not rely on hiding the controls alone.
- Preserve existing attendance records, manual entry permissions, attendance report access, and administrator upload/replace behavior.


### Packing Bags Stock Statement quantity-column visibility correction (01-Dec-2026)
- Use one uniform **110px width** for all 11 quantity columns: Opening Balance, Receipts OD/MTD/YTD, Consumption OD/MTD/YTD, Damages OD/MTD/YTD, and Closing Balance.
- Set the report table minimum width to **1654px** so the full-width quantity cells remain intact; retain horizontal scrolling rather than compressing or clipping quantity values to fit the viewport.
- Keep quantity values on one line, right-aligned, and within their own cells. Preserve the existing non-quantity column widths, report headings, all stock values, calculations, and Excel export layout.
- This is a permanent portal CSS presentation correction only; it must not modify stock records or calculation logic.


### Packing Bags Stock Statement screen-fit refinement (01-Dec-2026)
- Correct the prior 1654px-wide table treatment, which caused a horizontal scrollbar and could leave the left-side serial/item-code columns out of view.
- Use a 1459px minimum table width with fixed column proportions: Serial 40px, Item Code 118px, Description 330px, UOM 45px; Opening and Closing 100px each; each OD 68px, MTD 78px, and YTD 96px.
- Keep numeric values on one line and right-aligned; retain horizontal scrolling only when the actual viewport is narrower than the report. At a desktop viewport around 1540px, the complete table should fit with all columns visible from the left edge.
- Preserve report values, calculations, heading/logo, grand-total styling, and Excel export layout. No stock data or calculation logic changes.


### Packing Plant Performance Excel duration formatting correction (01-Dec-2026)
- In the Packing Plant Performance Excel export, source running-hour and stoppage-hour fields are decimal hours. Convert each of the eight duration fields (Packer 1/2/3 and Bulk running/stoppage hours) to Excel day fractions by dividing by 24 before applying the elapsed-time number format `[h]:mm`.
- Keep all dispatch quantity fields (On Date, MTD, YTD), production quantities, and TPH values as numeric quantities with decimal number formats; never apply a time format to MTD or any dispatch quantity.
- Preserve the portal display, report calculations, source data, workbook layout, and other exports. This is an Excel presentation/serialization correction only.


### Packing Bags Stock Statement equal quantity-column widths (01-Dec-2026)
- In the portal Packing Bags Stock Statement, all eleven numeric quantity columns (Opening Balance; Receipts OD/MTD/YTD; Consumption OD/MTD/YTD; Damages OD/MTD/YTD; Closing Balance) must use one consistent 92px width.
- Keep serial number, item code, description, and UOM widths independently sized. Retain horizontal scrolling as needed so all quantity figures remain fully visible and aligned; do not compress quantity columns unevenly.
- Presentation-only change; preserve quantities, stock calculations, data, and Excel export behavior.


### Packing Bags Stock Statement column sizing selector correction (01-Dec-2026)
- The earlier quantity-width rule depended on a fragile nested `:has()` selector and did not reliably reach the rendered report table. Replace that dependency with a direct `.packing-bag-statement .bag-stock-table` rule and an explicit 15-column HTML colgroup.
- Set the first four columns to 42px, 118px, 330px, and 45px respectively; set each of the eleven quantity columns to exactly 92px. Set the table width/minimum width to 1547px with fixed layout and retain horizontal scrolling.
- Verify the production build includes the updated main.jsx and CSS. Do not claim the portal is corrected until deployment succeeds and the live page is checked.
- Presentation only; no stock data, calculations, or Excel export changes.


### Packing Plant Running Hours sequential interval entry (02-Dec-2026)
- The first running-hours interval for each unit defaults to 00:00–24:00, allowing the user to set its actual start and stop.
- When the user adds another interval for the same unit and business date, initialize its start time to the latest existing interval's end time, not 00:00. Initialize its stop time to 24:00 so the user can adjust it.
- Example: after entering 01:00–03:00, the next interval must default to 03:00–24:00. Subsequent intervals continue from the previous latest end.
- Do not allow another interval when the latest interval already ends at 24:00; show a clear message. Preserve existing overlap validation, stoppage gap classification, and saved interval data.
- Implement in the live Production & Running Hours component, not a prototype-only screen. No existing running-hour records are to be rewritten by this UI change.


### Daily Stoppage Analysis report workbook-matched layout (02-Dec-2026)
- Use the supplied "Stoppage Report-Packing Plant.xlsx" as the visual reference for both the portal report and its Excel download.
- Retain the Andhra Cements logo in the left header area; center the company name, Dachepalli location, report title, and date/period in the remaining heading area. Use the same pale blue heading fill and red report-title emphasis as the reference.
- Keep the eleven report columns in this order: Stops Counter, Date, STOPs in a Day, Stop, Start, Duration, Reason for Stoppage, Stoppage Category, Day Stoppage Hrs, Day Run.Hrs, Day Prod.(MT).
- Apply full visible cell borders/grid lines to every header and data cell; use pale blue column headers and unit section bands, white detail rows, and a clearly bordered production total row. Do not change report calculations, interval ordering, grouping, or source records.
- Match the reference workbook's relative column proportions so the reason column is widest and the date/category/time/summary columns remain readable. In the portal, fit the complete 11-column report within desktop content width; allow horizontal scrolling on narrow mobile screens instead of clipping values.
- Match the supplied Excel template's A4 portrait page setup, 35% print scale, column widths, logo placement, 20.25-point heading rows, 28.35-point multi-line header rows, and 33.9-point unit/detail rows. Keep all data rows and totals in the export and preserve the existing date range and filename behavior.
- Display dates as DD.MM.YYYY in this report. This is a presentation-only change; preserve the existing calculations, report data, and daily stoppage entry workflow.


### Daily Stoppage heading line layout (02-Dec-2026)
- In the portal Daily Stoppage Analysis Report, render the company name, location, report title, and date/period as four separate centered lines.
- Keep the Andhra Cements logo aligned at the left of the heading; do not allow the heading text to collapse into one inline line.
- Preserve the existing Excel merged-cell heading, report table grid, column order, and report calculations.

### Daily Stoppage Excel compact sizing (02-Dec-2026)
- Export the Daily Stoppage Analysis workbook in landscape orientation, fitted to one page wide, with compact margins and practical column widths.
- Use compact 9–10 pt body/header typography, reduced row heights, and a sensible initial worksheet zoom (80%).
- Retain the logo, four-line heading, all report columns, borders/grid lines, section grouping, duration formats, and totals; do not change calculations or records.


### Daily Packer Running Hours Report (03-Dec-2026)
- Add a separate **Daily Packer Running Hours Report** to the Packing Plant Reports selector, using the existing authenticated `get_packing_plant_performance_report` RPC as the single source of truth. Do not create a second running-hour calculation or modify stored running-hour records.
- Show the Andhra Cements logo at the left and center the company name, Dachepalli location, report title, and selected date/period in the same compact heading treatment as the Daily Stoppage Analysis Report.
- Display four sections in this order: Packer 1, Packer 2, Packer 3, Bulk Loading. Each section contains one row per business date in the selected range and a bordered section total.
- Use these columns in order: S.No., Date, OPC Qty (MT), OPC Running Hrs, PPC Qty (MT), PPC Running Hrs, Total Qty (MT), Running Hrs, TPH. For Bulk Loading, the OPC/PPC columns are not applicable and display a dash; total quantity, running hours, and TPH are the Bulk Loading values.
- OPC/PPC production and running-hour splits must come from the existing grade-wise performance rows; section daily total quantity, running hours, and TPH must come from the corresponding Total grade row. Quantities remain numeric MT values; running hours display as elapsed HH:MM and are not added across assets.
- Portal and Excel download must use the same data, date range, grouping, column order, compact presentation, logo, visible cell borders/gridlines, pale-blue headings/section bands, and clearly highlighted section totals. Excel is landscape, fitted to one page wide, with compact margins and 80% initial worksheet zoom.
- Do not add invented stop/restart times, alter the Daily Stoppage Report, change TPH adjustment rules, or modify source records.


### Daily Packer Running Hours interval detail (03-Dec-2026)
- The Daily Packer Running Hours Report must show the saved, adjusted running intervals, not only one daily aggregate row. Reuse `get_packing_plant_stoppage_report(p_date_from,p_date_to)->running_rows` as the authoritative interval source; do not query protected interval tables directly from the browser and do not create a second adjustment calculation.
- Load the existing performance report and the stoppage report in the same date range. Use performance grade rows for daily OPC/PPC quantities, running-hour totals and TPH; use `running_rows` for interval Start Time, End Time and Duration.
- Render one detail row per saved running interval, repeating the date and showing daily grade/quantity/TPH summary values only on the first interval row for that date/asset. Show daily summary values once so section totals are not double-counted. Include a placeholder detail row with em dashes when no saved interval times exist; never manufacture interval times for historical aggregates.
- The report columns are: S.No., Date, Start Time, End Time, Duration, OPC Qty (MT), OPC Running Hrs, PPC Qty (MT), PPC Running Hrs, Total Qty (MT), Running Hrs, TPH. For Bulk Loading, OPC/PPC quantity and running-hour columns are dashes.
- Section totals must sum daily quantities and daily running-hour values once per business date. The interval-duration subtotal sums only actual returned running intervals and is kept separate from daily running-hour totals, because historical daily summaries may have no interval timestamps.
- Match the portal and Excel layouts, including the Andhra Cements logo, centered heading, pale-blue section/header bands, visible borders/gridlines, highlighted section totals, DD.MM.YYYY dates, H:MM durations, landscape fit-to-width Excel export, and compact zoom.
- This is a permanent source implementation using existing stored records and the existing authenticated RPC; no production records or database schema are changed.


### Packing Bag Usage upload validation correction (03-Dec-2026)
- Historical upload date coverage from 01-Apr-2026 through 18-Nov-2026 is valid; the parser must accept Excel serial dates, native Date cells, DD/MM/YYYY, DD-MM-YYYY, YYYY-MM-DD, and textual month dates such as 01-Apr-2026. Validate real calendar dates, not only string shape, and retain the existing allowed window of 01-Apr-2026 through local today.
- Bag type matching must include all active master bag types. In addition to OPC/PPC Yellow, White, Grey and PPC Laminated Yellow aliases, map PPC_LAMINATED_SUPER to common labels including PPC Super Laminated and PPC Super Laminated Bags.
- Keep the validation preview row-specific and never relax the financial-year date guard. No historical consumption/damages rows are changed until an administrator confirms upload.


### Packing-bag upload parser safeguards (03-Dec-2026)
- The date-wise upload parser must recognize both the correct **Consumption** header and the common source-workbook misspelling **Consumtion** (one p omitted). A misspelled header must not silently become a zero-consumption column.
- Excel date cells are calendar dates. Parse SheetJS Date values using UTC year/month/day fields so browser timezone offsets cannot shift an uploaded date to the previous or next day.
- Required Date, Bag Type, Consumption, and Damages mappings must all be present before an upload can be confirmed. Never silently substitute zero because a required column was not mapped.
- Historical upload corrections must be reviewed against the source workbook before re-upload. Do not automatically rewrite existing production usage rows or receipts as part of a parser fix.


### Authoritative packing-bag actual consumption correction (03-Dec-2026)
- Treat the administrator-confirmed workbook `PP Bags(1).xlsx` as the authoritative actual-consumption source for OPC Yellow, OPC White, PPC Yellow, PPC White, and PPC Laminated Yellow Bags.
- The workbook contains 201 dated rows per bag type, covering 01-Apr-2026 through 18-Oct-2026 (1,005 rows total), with no duplicate bag-type/date keys or blank required fields. Preserve source quantities exactly, including fractional NOS values where present; do not multiply uploaded actuals by 20 again.
- Correct only `consumption_qty` for the existing 1,005 matching rows. Preserve their existing `damages_qty`, all records dated 19-Oct-2026 onward, receipts, opening balances, and other production data.
- The committed data migration `supabase/migrations/20261203091742_correct_packing_bag_actual_consumption.sql` is guarded by the expected row count and aborts unless exactly 1,005 rows are updated. It resolves bag IDs by active master names and maps each daily quantity from the workbook calendar sequence.
- Workbook consumption totals for 01-Apr–18-Oct-2026: OPC Yellow 1,559,829; OPC White 1,560,510; PPC Yellow 4,268,151; PPC White 103,940; PPC Laminated Yellow 148,540 NOS. Total: 7,640,970 NOS. Workbook damages totals are retained as existing portal actuals and are not overwritten by this correction.
- Existing portal actual uploads from 19-Oct–18-Nov-2026 remain unchanged. Dispatch-based calculation applies only to dates without an uploaded actual record. The stock statement must continue to use the opening-balance and receipt ledger, with daily opening/closing continuity.
- A stored historical baseline discrepancy must not be hidden by changing opening balances or receipts. Reconcile balances from the authoritative opening balances, receipt ledger, actual consumption and damages; report any unexplained variance separately.


### Verified packing-bag stock ledger after actuals correction (03-Dec-2026)
- Independently reconcile the 03-Dec-2026 statement from FY opening balances, receipt transactions, actual usage uploads through 18-Nov, and dispatch-derived usage only for uncovered dates from 19-Nov onward.
- Latest live-ledger recalculation for 03-Dec-2026: opening balance 1,375,230 NOS; receipts OD 51,107, MTD 51,107, YTD 10,520,607; consumption OD 17,040, MTD 79,840, YTD 9,140,590; damages OD 8, MTD 34, YTD 3,757; closing balance 1,409,289 NOS.
- Latest calculated closing balances on 03-Dec-2026: OPC Yellow 410,273; OPC White 79,090; PPC Yellow 414,937; PPC White 44,325; PPC Laminated Yellow 41,557; OPC Grey 343,000; PPC Grey 25,000; PPC Super Laminated 51,107 NOS.
- Rechecking current live dispatch-derived usage for PPC Yellow from 19-Nov through 03-Dec gives 263,610 NOS, 400 NOS above the previous calculation checkpoint. The current live dispatch rows are used without an invented adjustment; this changes PPC Yellow YTD consumption to 5,135,839 and closing stock to 414,937 NOS. Actual uploaded workbook quantities and actual usage uploads are unchanged.
- Grey-bag consumption remains zero while the corresponding white-bag closing stocks are positive (OPC White 79,090; PPC White 44,325). Do not consume grey bags prematurely.
- The stored 18-Nov historical baseline closing for OPC Yellow is 541,227 NOS, while the ledger recomputed from the approved 01-Apr opening balance, recorded receipts, authoritative actual consumption and damages is 461,227 NOS. The 80,000 NOS variance remains unexplained; do not insert an unsupported adjustment or change the opening balance/receipts to force agreement. Other standard bag-type historical closes reconcile to the stored baseline.
- The above figures are independently verified from database ledger rows. The authenticated `get_packing_bag_stock_statement` RPC/report-screen runtime still requires verification through an authorized portal session; do not describe the UI report as runtime-tested until that check is completed.

- Daily ledger validation across all eight active bag types from 01-Apr through 03-Dec produced 1,976 date/type rows and zero opening-to-prior-closing continuity errors. It also identified three temporary negative PPC Yellow balances: 03-Apr (-3,827 NOS), 04-Apr (-3,827 NOS), and 05-Apr (-3,547 NOS). The recorded receipts include 36,000 NOS on 01-Apr and 25,000 NOS on 05-Apr; preserve those source receipt dates and quantities unless the user supplies a correction. Do not hide these historical negative positions with an invented stock adjustment.

- Detailed 18-Nov OPC Yellow baseline trace: FY opening 154 + receipts before 18-Nov 2,198,000 - consumption before 18-Nov 1,795,769 - damages before 18-Nov 715 = calculated 18-Nov opening 401,670 NOS. Adding 18-Nov receipts 68,000 and subtracting 18-Nov consumption 8,440 and damages 3 gives 18-Nov closing 461,227 NOS. The stored baseline instead records opening 481,670 and closing 541,227, exactly 80,000 NOS higher at both points. The discrepancy is therefore isolated to the stored 18-Nov OPC Yellow snapshot opening/closing fields; it is not explained by the currently recorded FY opening, receipt transactions, authoritative consumption, or damages. Leave the baseline unchanged pending source-document confirmation; the stock-statement RPC uses the fully complete uploaded history and recalculates from the FY opening/receipts/actuals rather than using the stale baseline closing.


### PPC Yellow early-April negative-stock trace (03-Dec-2026)
- The live PPC Yellow master mapping is item code `BG-PP-PPC-Y`, product code `PPCH`, sales channels DLR/DTR/GODOWN, and 20 bags/MT. The 01-Apr-2026 FY opening balance is 12,324 NOS.
- The daily usage function confirms that each date 01-Apr through 08-Apr has an uploaded actual row (`has_upload=true`); dispatch consumption is null on these dates. Use the uploaded actual quantities directly, without multiplying by 20 again.
- Verified ledger sequence: 01-Apr opening 12,324 + receipt 36,000 - actual consumption 14,540 - damages 6 = closing 33,778; 02-Apr closing 8,968 after consumption 24,800 and damages 10; 03-Apr closing -3,827 after consumption 12,790 and damages 5; 04-Apr remains -3,827 with zero consumption/damages and no receipt; 05-Apr becomes -3,547 after receipt 25,000, consumption 24,710 and damages 10; 06-Apr closes 45,200 after receipt 57,000, consumption 8,250 and damages 3.
- The receipt ledger source references identify the 01-Apr 36,000, 05-Apr 25,000, 06-Apr 57,000 and 08-Apr 49,500 receipts as historical receipt data provided by the user. These records establish the dates currently stored in the database, but do not independently prove the physical receipt/issue timing at the warehouse.
- The negative balance is the direct arithmetic result of the opening balance, recorded receipt dates/quantities, actual consumption and damages supplied. It persists through 05-Apr and is cleared by the 06-Apr receipt. Retain and display the negative ledger balance; it must not block statement generation.
- Use the supplied records as the calculation inputs. Do not ask the user for additional supporting documents merely because the calculated balance is negative, and do not invent a stock adjustment or silently change receipt dates/quantities, opening balance, actual consumption, or damages. No production data was changed during this investigation.


### Packing-bag daily ledger and reconciliation export (03-Dec-2026)
- Add a separate **Daily Stock Ledger** view under Reports → Packing Bags Stock Statement; keep the existing summary statement intact.
- The ledger is date-wise and bag-type-wise, with Date, Item Code, Bag Type, UOM, Opening Balance, Receipts, Consumption, Damages, Closing Balance, and Consumption Source (Actual upload / Dispatch-derived).
- Opening balance for each row is calculated from the approved FY opening balance plus all preceding daily receipts less preceding consumption and damages. Closing = Opening + Receipts − Consumption − Damages; the next day's opening must equal the prior day's closing. This must work even when the user selects a ledger start date later than 01-Apr by calculating the carry-forward from FY start.
- Actual uploaded consumption/damages take precedence for a date; otherwise use the existing dispatch-derived calculation. Keep negative balances visible; never hide them or create an adjustment. No production data is modified by ledger viewing or Excel export.
- Provide selectable From/To dates (maximum 371-day displayed range) and an Excel download with all date/bag rows, numeric values, filterable headings, frozen headings, and source label.
- Database function public.get_packing_bag_ledger(date,date) is authorized only for active signed-in portal roles (admin, viewer, uploader, dispatch_uploader); anonymous execution is revoked. The function derives opening carry-forward from FY start and returns daily ledger rows. Migration: supabase/migrations/20261203114500_add_packing_bag_daily_ledger.sql.
- Source implementation: starter/andhra-cements-portal/src/main.jsx. The ledger report is a read-only reconciliation aid; it does not update balances or source transactions.


### Packing-bag ledger SQL ambiguity correction (03-Dec-2026)
- Corrected public.get_packing_bag_ledger(date,date) after the portal reported PostgreSQL error `column reference "usage_date" is ambiguous`.
- All output expressions and date filters in the final SELECT now use fully qualified CTE aliases (for example, `bl.ledger_day`), preventing the PL/pgSQL RETURNS TABLE output variable `usage_date` from shadowing a CTE column.
- Applied Supabase migration version `20261203111246`; source migration: `supabase/migrations/20261203111246_fix_packing_bag_ledger_usage_date_ambiguity.sql`.
- Verified the RPC by running it under an active admin JWT subject for 03-Dec-2026: it returned 8 bag rows for that date without ambiguity. This was a read-only test; no stock or transaction data was changed.


### Optional bag-type filter in the daily ledger (03-Dec-2026)
- Added a **Bag Type (Optional)** selector to the Packing Bags Daily Stock Ledger. Default **All Bag Types** preserves the full date-wise ledger; selecting a bag type filters the displayed rows and the Excel export to that bag type.
- The date range and underlying ledger RPC are unchanged. Filtering is presentation-only and does not modify stock, receipt, consumption, or damage records.
- Implementation: `starter/andhra-cements-portal/src/main.jsx`; committed as `83ad3e60a5803892de82e95a373f9ff660b20dd1`.


### Actual-upload-only packing-bag usage cutoff (03-Dec-2026)
- For every active bag type and every date from **01-Apr-2026 through 18-Nov-2026 inclusive**, consumption and damages must come only from the actual upload table. Dispatch/production-derived quantities must never be used as a fallback during this historical period.
- An uploaded zero is an authoritative zero. For a bag type/date with no actual upload row, consumption and damages are zero and the source label is **No actual upload (production excluded)**; do not substitute production-derived values.
- From **19-Nov-2026 onward**, preserve the existing precedence: an actual upload wins when present; otherwise use the existing dispatch-derived calculation.
- This is enforced centrally in `private.packing_bag_usage_daily(date,date)`, which is shared by the Daily Stock Ledger and `get_packing_bag_stock_statement(date)`. The Daily Stock Ledger source label distinguishes actual uploads, missing historical uploads where production is excluded, and dispatch-derived rows after the cutoff.
- Verified under an authenticated admin context: 01-Apr–18-Nov returned 1,856 date/type rows, comprising 1,160 actual-upload rows (five uploaded bag types × 232 days) and 696 rows with no historical actual upload (three additional bag types × 232 days); the latter have zero consumption and zero damages. Total actual-upload consumption in that period is 8,662,960 NOS and actual-upload damages are 3,564 NOS. No dispatch-derived quantities were included in this period.
- Verified 19-Nov–03-Dec: dispatch-derived fallback remains active where there is no actual upload (120 rows, 478,780 NOS consumption and 194 NOS damages). The authenticated ledger returned zero opening/closing formula mismatches across the historical 1,856 rows.
- Applied Supabase migrations `20261203111924_packing_bag_actual_only_through_20261118`, `20261203111944_label_actual_only_packing_bag_ledger_period`, and `20261203112309_packing_bag_stock_statement_actual_only_history`. These migrations change calculation logic only; no uploaded actuals, receipts, opening balances, or stored production records were modified.


### Packing-bag stock statement historical source alignment (03-Dec-2026)
- The Stock Statement has an anchor-date path that previously fell back to stored baseline consumption when an active bag type had no complete actual-upload coverage. This could continue to show production-derived historical usage for bag types with no actual upload, even after correcting the shared daily usage function.
- Updated `public.get_packing_bag_stock_statement(date)` so historical consumption and damages through 18-Nov-2026 are always sourced from actual-upload totals only. Missing actual-upload history for a bag type is treated as zero; stored baseline consumption is no longer used as a substitute. Receipts and FY opening balances remain the stock-balance inputs.
- The post-18-Nov period continues to use the shared usage function, which applies actual-upload precedence and dispatch-derived fallback only from 19-Nov-2026 onward.
- Authenticated admin RPC verification passed for both 18-Nov and 03-Dec. On 18-Nov the statement returned actual-upload YTD consumption 8,662,960 NOS and damages 3,564 NOS; OPC Grey, PPC Grey, and PPC Super Laminated historical consumption/damages were all zero. The 03-Dec statement also returned the expected post-cutoff calculations, including the 51,107 NOS PPC Super Laminated receipt and zero consumption for the new bag types where no dispatch fallback was applicable.
- Migration: `supabase/migrations/20261203112309_packing_bag_stock_statement_actual_only_history.sql`. No stock, receipt, upload, opening-balance, or dispatch source rows were edited.


### PPC Super Laminated zero FY opening balance (03-Dec-2026)
- The 31-Oct-2026 Stock Statement showed **Not Set** for PPC Super Laminated (`BG-LM-PPC-SUPER`) because the bag type had no FY 2026–27 opening-balance row. This caused both the bag's opening/closing balances and the aggregate opening/closing totals to become null.
- Added an explicit FY opening balance of **0 NOS** effective 01-Apr-2026. This is consistent with the absence of any receipts or usage for this bag type through 31-Oct; its first receipt is 51,107 NOS on 03-Dec-2026.
- Verified the authenticated Stock Statement for 31-Oct-2026: PPC Super Laminated opening = 0, closing = 0, and the grand totals now calculate as opening **916,055 NOS** and closing **845,836 NOS**. All other quantities remain unchanged.
- Migration: `supabase/migrations/20261203112640_set_zero_fy_opening_for_ppc_super_laminated.sql`. This inserts only the missing zero opening-balance row; no receipts, actual consumption, damages, or other opening balances were changed.
- Updated the Stock Statement explanatory text to accurately describe the actual-upload-only period (01-Apr–18-Nov) and dispatch-derived fallback from 19-Nov onward.


### Attendance date-range ledger summary (03-Dec-2026)
- Attendance Report is an employee-wise ledger for a selected From Date / To Date range. It retains one employee per row, one date column per calendar date, and displays shift codes A/B/C/G in each date cell; multiple shifts on one date remain visible together (for example, `A + B`). Employees with no attendance remain in the register.
- The Shift selector now filters both date-wise ledger cells and all summary calculations; previously it was displayed but did not affect the calculated register.
- Period summary columns now include Actual Duty Days, Extra Duty Days, Total Attended Days, and Total Duties. Total Attended Days counts distinct attended dates; Total Duties counts individual shift entries, so double duty is retained without inflating the number of attended dates.
- Excel download mirrors the selected date range, shift filter, date-wise ledger and summary columns, including the TOTAL row.
- Existing attendance classifications and source rows are read-only in this report; no attendance records were changed.


### Optional employee selection in Attendance Report (03-Dec-2026)
- Added an optional Employee Name selector to the Attendance Report. The default **All Employees** selection preserves the full employee-wise date-range ledger; choosing one employee filters the ledger, summary cards, TOTAL row, and Excel export to that employee.
- Employee selection composes with the existing date range, shift filter, and text search. Clear Filters restores All Employees.
- This is a report-only filter; it does not alter attendance source records.

### Attendance report employee filter placement
- The optional Employee Name selector is displayed in the Attendance Report filter area alongside From Date, To Date and Shift, before Generate Report.
- `All Employees` remains the default. Choosing an employee filters the date-wise ledger, summary totals and Excel export using the same report filter state.
- The selector is populated from active Employee Master records and sorted by employee name.
- This is a permanent source-code change; no attendance data or database records are modified.

### Under Loading report: latest uploaded file snapshot only (04-Dec-2026)
- Under Loading is a current snapshot report, not a cumulative historical ledger. Always display today's India-local date (Asia/Kolkata) as the report date; the APK hides the date selector and requests the current date for authorization.
- The report must read only the latest uploaded Under Loading file. In the current storage model, the newest `report_date` among `private.report_saved_lines` rows where `kind = 'allocated'` identifies that latest file snapshot. Do not union older allocated dates, carry older trucks forward, or apply a latest-record-per-truck rule across historical snapshots.
- Treat every allocation from an older Under Loading file as already loaded/invoiced and exclude it from the current Under Loading report. Include all lines from the latest file and aggregate their product quantities into the existing truck/order report layout.
- The backend continues to authorize the current report date with `private.assert_viewer_date_access(p_date)` and requires an active viewer/admin profile. The report date shown is the requested current date; the source snapshot date is selected independently as the maximum allocated `report_date`.
- Latest live snapshot audit on 04-Dec-2026: 8 allocated source lines, 7 distinct truck identifiers, 8 grouped report rows, and 229.00 MT total (Clinker 35.00, OPC53B 70.00, OPC53H 35.50, PPCB 73.00, PPCH 15.50 MT). Older snapshots are excluded. No source allocation, invoice, upload, or dispatch records were changed.
- Applied Supabase migration `202612040005_under_loading_latest_file_snapshot_only.sql`. The same SQL is committed under `supabase/migrations/`; source-level aggregation was checked against the live data. Authenticated report response and on-device display still require user verification.



### Historical grade-wise Packing Plant actual upload and daily stoppage calculation (04-Dec-2026)
- Admin-only upload is available from the Packing Plant Performance Report. The workbook has two header rows and four operating sections: Packer 1, Packer 2, Packer 3 and Bulk Loading. Each section has OPC Qty, Running Hours, PPC Qty and Running Hours. The final TOTAL block is a reconciliation-only aggregate and is not stored as a fifth asset.
- The upload stores all 8 date/section/grade combinations for every dated row. Blank grade cells are authoritative zero values, allowing a complete date to be identified safely. A date is used by reports only when all 8 rows are present and each section's combined OPC + PPC running hours are at most 24:00; invalid/incomplete legacy rows remain on the prior report path until corrected and re-uploaded.
- Excel time cells are read as serial values (not local-time-shifted JavaScript Date values). Text times such as 05:15 and numeric Excel time fractions are converted to decimal hours without India/UTC epoch drift.
- Validation rejects a section/day where combined OPC + PPC running hours exceed 24:00, or where positive production has no positive running-hour entry. The TOTAL block is checked against the sum of the four sections and is not imported.
- For complete historical upload dates through 03/12/2026, grade-wise production and running hours are authoritative in the Packing Plant Performance Report. Daily stoppage for each section is calculated as 24:00 minus the sum of OPC and PPC running hours. Stoppage is carried on the Total grade row only, avoiding double-counting across OPC/PPC.
- The Daily Stoppage Report uses the same calculated daily running/stoppage totals for complete historical upload dates; where no reason/time detail exists, it displays a calculated summary without inventing stop/restart times. Existing reason entries are retained as report details and proportionally reconciled to the calculated daily stoppage total; source reason records are not modified.
- Historical upload is restricted to dates through 03/12/2026. Fresh entries from 04/12/2026 onward continue under the separate forward-only TPH adjustment rules. No historical rows are changed merely by deploying this feature; matching rows are replaced only when an administrator uploads and confirms a file.
- Existing saved history audit before re-upload: 1,031 rows across 214 dates from 01/04/2026 through 31/10/2026. A known time-conversion defect in the earlier browser upload shifted Excel time-only cells; the corrected parser is designed so the administrator can preview and explicitly re-upload the source actuals. No existing records are modified by this migration.


### Historical upload save-button visibility correction (04-Dec-2026)
- The Save / Upload control is always visible in the administrator historical grade-wise upload panel. It remains disabled until a workbook has been selected and the parser has produced a valid preview, then becomes enabled for explicit confirmation.
- When parsing or validation fails, the validation message remains visible and explains why saving is unavailable; the panel no longer makes the save control disappear.

### Historical stoppage display in Packing Plant Performance (04-Dec-2026)
- Historical grade-wise actuals are complete only when all 8 OPC/PPC rows across the 4 packing assets are present for a date and each asset's combined running hours do not exceed 24:00.
- In the Packing Plant Performance report, the historical **Total** grade row must display each asset's daily stoppage as `max(0, 24 - total OPC/PPC running hours)` for dates before 04-Dec-2026. Individual OPC53/PPC grade rows must not duplicate this day-level stoppage.
- This is a presentation safeguard for the historical Total row; it does not write to or alter saved historical actuals. New dates from 04-Dec-2026 continue to use the forward-only TPH adjustment/reporting logic.

### Historical Packing Plant quantity reconciliation to cement dispatch (04-Dec-2026)
- One-time historical reconciliation covers Packing Plant grade-wise actual dates **01-Apr-2023 through 23-Nov-2026**, using only cement dispatch records dated on the same business date. Dispatch records after 23-Nov-2026 are outside the uploaded Packing Plant history and are not used.
- Product mapping is by operating section and grade:
  - **Bulk Loading:** OPC53B + PPCB.
  - **Bag packers (Packer 1/2/3 combined):** OPC53H for OPC53; PPCH + PPCL + PPCSUPERL for PPC.
  - Cancelled invoices are excluded from the dispatch target.
- For each date/section/grade with positive saved production, the dispatch target is distributed proportionally across the existing unit-level production quantities. Packer 1/2/3 retain their existing relative production shares; Bulk Loading is a single unit. Quantities are rounded to 0.01 MT and the final positive unit absorbs the rounding residue so the combined quantity equals dispatch exactly.
- Where the date has cement dispatch records but a section/grade has zero dispatch, its saved production quantity is set to zero. Where the date has no cement dispatch records at all, existing production quantities are left untouched. The 15 no-dispatch dates in this source range all had zero Packing Plant production quantity.
- Where dispatch is positive but the corresponding section/grade has zero source production and zero running hours, the system does **not** invent a packer/unit allocation. Those source quantities remain unchanged and are flagged for manual review.
- Live reconciliation batch c5a86b6e-3a77-4a82-bc1c-202612041100 updated **397** source quantity rows (including six rows set to zero) and wrote **423** audit rows: 397 adjusted rows plus 26 manual-review rows covering 12 date/section/grade exceptions. Net production quantity change across adjusted rows: **-1,654.78 MT**.
- After adjustment, **4,254** date/section/grade groups match their non-cancelled dispatch target exactly. The only remaining 12 mismatched groups are the manual-review exceptions:
  - 10-Jun-2023 Bag OPC53: 20.00 MT dispatch, no production/running-hour basis.
  - 19-Jun-2023 Bulk PPC: 158.43 MT dispatch, no production/running-hour basis.
  - 28-Jun-2023 Bulk OPC53: 30.26 MT dispatch, no production/running-hour basis.
  - 29-Jun-2023 Bulk OPC53: 30.02 MT dispatch, no production/running-hour basis.
  - 07-Nov-2023 Bag PPC: 139.00 MT dispatch, no production/running-hour basis.
  - 07-May-2024 Bag PPC: 608.00 MT dispatch, no production/running-hour basis.
  - 13-May-2024 Bag PPC: 71.00 MT dispatch, no production/running-hour basis.
  - 16-Jun-2024 Bag PPC: 574.00 MT dispatch, no production/running-hour basis.
  - 14-Aug-2024 Bag OPC53: 497.25 MT dispatch, no production/running-hour basis.
  - 14-Aug-2024 Bag PPC: 701.50 MT dispatch, no production/running-hour basis.
  - 14-Aug-2024 Bulk OPC53: 476.50 MT dispatch, no production/running-hour basis.
  - 23-Sep-2025 Bulk PPC: 34.56 MT dispatch, no production/running-hour basis.
- **Only production_mt was changed.** No running_hours, stoppage data, source dispatch rows, cancelled-invoice rows, or uploaded source files were changed. Verified running-hour totals remain Packer 1 6,392.30 h, Packer 2 6,751.80 h, Packer 3 5,151.73 h, and Bulk Loading 8,342.55 h.
- Audit is stored in private.packing_plant_quantity_reconciliation_audit with RLS enabled and no direct access granted to anon/authenticated roles. Applied migrations: 20261204094423_packing_plant_dispatch_quantity_reconciliation_audit and 20261204094606_include_ppc_super_laminated_in_packing_plant_dispatch_totals; committed source migrations: supabase/migrations/20261204110000_packing_plant_dispatch_quantity_reconciliation_audit.sql and supabase/migrations/20261204111000_include_ppc_super_laminated_in_packing_plant_dispatch_totals.sql.
- PPC Super Laminated (PPCSUPERL) is included as PPC bagged dispatch in both Packing Plant Performance dispatch totals and the stoppage report's bagged dispatch calculation so report dispatch totals use the same product mapping as the reconciliation.
- Database source rows and report-function product-code mappings were verified directly. Authenticated portal RPC rendering has not been runtime-tested in this session; refresh and verify the Packing Plant Performance report in the portal before treating the screen itself as runtime-verified.

### Daily Packing Summary: historical actuals and current shift sources (04-Dec-2026)
- Fixed the integrated Daily Packing Summary report source. Before 24-Nov-2026 it reads the uploaded/reconciled `public.packing_plant_grade_performance_daily` records, grouped by business date and packing asset. From 24-Nov-2026 onward it reads the shift-based daily stoppage report. The two periods are non-overlapping and are combined in date order.
- Historical daily production is the sum of saved OPC/PPC quantities across Packer 1, Packer 2, Packer 3 and Bulk Loading. Historical running hours are summed across the same assets. Historical stoppage hours are calculated as the sum, per asset/day, of `greatest(0, 24 - combined OPC/PPC running hours)`. Active packers count only Packer 1/2/3 with positive running hours.
- New shift-based dates retain the existing shift-report calculation and dispatch-derived production. Truck-loading quantity is joined by business date; if no truck-loading record exists, the report displays zero rather than suppressing the daily row.
- Daily Packing Summary supports a date range up to 2,000 days so the complete historical actual upload span (01-Apr-2023 onward) can be reported; other integrated reports retain the 1,096-day/3-year limit. Nested shift report calls are restricted to dates from 24-Nov-2026 onward so the historical range does not exceed the shift report's own date limit.
- Applied live migration `20261204095430_daily_packing_summary_historical_and_shift_sources`; committed migration `supabase/migrations/20261204120000_daily_packing_summary_historical_and_shift_sources.sql`.
- Direct database verification confirms the function now references the grade-wise historical source and current shift source. Historical daily source data exists for 01-Apr-2023 through 23-Nov-2026; current shift records exist for 01-Dec-2026 through 03-Dec-2026. Authenticated portal rendering has not been directly exercised in this session.

### Cement Dispatch vehicle-number import validation (04-Dec-2026)
- The Cement Dispatch importer accepts common vehicle-number column headings after normalization: VehicleNo / Vehicle No, Vehicle Number, Truck No, Truck Number, Vehicle Registration No, Vehicle Reg No, and Registration No.
- The invoice preview now displays the parsed Vehicle No and warns with the exact count of rows where the vehicle number is blank before confirmation. A blank vehicle number remains permitted because some source rows may genuinely have no vehicle assigned; the warning asks the uploader to inspect the workbook rather than silently treating a missing/unrecognized column as valid data.
- This is an import-parser and preview-only safeguard. It does not backfill, alter, or overwrite existing dispatch records and does not prove whether earlier missing values came from blank source cells or a previously unsupported header.
- Source committed in `starter/andhra-cements-portal/src/CementDispatchUpload.jsx` as commit `6cf23b775369d76df347f0ecdbe5ec641fb1ea87`. Deployment and authenticated portal verification remain pending.


### PPC Super Laminated bag consumption mapping (05-Dec-2026)
- PPC Super Laminated bag item code is `BG-LM-PPC-SUPER`; its dispatch product code is `PPCSUPERL`.
- Consumption is calculated at **20 NOS per MT** of non-cancelled `PPCSUPERL` dispatch, with no sales-channel restriction (all sales channels).
- Damage rate is **0.1%** of daily calculated consumption, rounded to whole NOS using the existing shared daily usage calculation.
- The bag type already had the 20-bags-per-MT factor and 0.1% damage rate, but its `product_codes` array was empty. The migration maps `PPCSUPERL` to `PPC_LAMINATED_SUPER`; no other bag type is mapped to this product code.
- The shared `private.packing_bag_usage_daily` function remains the sole calculation path. Actual uploaded consumption/damages remain authoritative through 18-Nov-2026; from 19-Nov-2026 onward dispatch-derived consumption/damages are used only when no actual upload exists. Cancelled invoices continue to be excluded.
- Verification after migration: the 04-Dec-2026 `PPCSUPERL` dispatch total produced **300 NOS** consumption (15.00 MT × 20). Daily damages calculate to **0 NOS** because 0.1% of 300 is 0.30 NOS and the established whole-bag rounding is applied. There are currently no actual-upload rows for PPC Super Laminated; no historical upload rows were created or altered.
- Applied live migration `20261205024934_map_ppcsuperl_to_super_laminated_bags`; committed matching source migration: `supabase/migrations/20261205024934_map_ppcsuperl_to_super_laminated_bags.sql`. This changes only bag-type mapping/configuration; it does not alter opening balances, receipts, uploads, or stored dispatch data.


### Daily Stoppage Report: 5-minute time display and decimal daily totals (05-Dec-2026)
- Confirmed display rule: recorded Stop and Start times are rounded to the nearest 5 minutes for the report; each displayed interval duration is recalculated from those rounded times, including intervals that cross midnight. Historical aggregate rows that have no recorded Stop/Start times remain duration-only; the report does not fabricate times.
- Day Stoppage Hrs and Day Run.Hrs display as decimal hours with exactly two decimal places in the portal and Excel export. The underlying daily totals remain sourced from the existing authoritative stoppage report calculation; they are not recalculated from individually rounded display intervals. This preserves the existing per-asset daily running/stoppage reconciliation (24 hours where a complete day source exists).
- This is presentation-only. No saved running intervals, stoppage records, historical uploads, daily totals, or database functions are modified.


### Daily Stoppage Report 24-hour reconciliation correction (04-Dec-2026 review)
- For shift-based daily report dates from 24-Nov-2026 onward, displayed Day Stoppage Hrs is derived as 24.00 minus displayed Day Run.Hrs. This prevents independently rounded daily totals from failing the 24-hour business-day reconciliation.
- For 04-Dec-2026, the source shift records contain exactly 1,440 minutes per asset before TPH adjustment. Displayed running hours remain P1 3.87, Bulk 8.88, P2 7.66, P3 3.44; therefore displayed stoppage hours are P1 20.13, Bulk 15.12, P2 16.34, P3 20.56.
- No source running intervals, stoppage entries, production quantities, or database rows are edited. The correction applies consistently to the portal report and Excel export.

### Administrator correction of Shift Incharge stoppage reasons (05-Dec-2026)
- Daily Stoppage Reason Entry continues to allow authorized Shift Incharge/uploader users to submit new reason entries. Saved entries are now editable from the saved-reasons register by administrators only; the Edit action preloads the saved category, reason, interval times and hours into the entry form, and the administrator must explicitly save the update.
- The update preserves the original row and creator, recalculates/validates the edited duration using the entered interval when both times are supplied, and rechecks the selected asset/date against its available daily stoppage hours while excluding the row being edited from the existing entered-hours total.
- Edit action visibility no longer depends solely on the parent screen's role prop: the report component independently verifies the signed-in user's active profile role. The Edit control remains visible in each saved row (disabled for non-admin users), while database RLS remains the final authorization boundary.
- Backend RLS now permits UPDATE only when `private.is_admin()` is true. This is enforced in Supabase, not only by hiding the Edit control in the portal. A database trigger refreshes `updated_at` and records the administrator's user ID in `updated_by` for each edit.
- No existing stoppage reason rows were rewritten by this change. Existing add/read/delete policies remain otherwise unchanged.
- Applied migration: `20261205090000_admin_only_daily_stoppage_reason_edits`; committed source migration: `supabase/migrations/20261205090000_admin_only_daily_stoppage_reason_edits.sql`.


### Dedicated All Stoppage Reasons register (05-Dec-2026)
- Added a separate **All Stoppage Reasons** tab within Packing Plant Integrated Reports, independent of the report selector. The register loads saved daily stoppage reasons across the selected period (default 01-Apr-2026 through the current date), with date filters and paginated reads so the Supabase 1,000-row response limit does not truncate the register.
- The register shows business date, packing section, category, stop/restart times, reason, duration and administrator actions. Administrators can edit a saved row in the tab itself or remove it after confirmation. The existing Daily Stoppage Report saved-reasons list remains available; its Delete action is now also disabled for non-administrators.
- The edit form uses the same validated save path as Daily Stoppage Reason Entry, preserving the original record and creator and refreshing the active register after save. No source stoppage rows are changed merely by deploying the tab.
- Removal is restricted in both the interface and database: the prior operator/uploader DELETE policy was replaced with an authenticated private.is_admin() DELETE policy. Existing active-user read access and authorized uploader/admin insert access remain unchanged. Applied migration 20261205100000_admin_only_daily_stoppage_reason_deletes; committed source migration supabase/migrations/20261205100000_admin_only_daily_stoppage_reason_deletes.sql.
- Source changes are committed. Portal build/deployment and authenticated runtime behavior must be verified before treating the new tab as live.


### Unified All Saved Stoppage Reasons register (05-Dec-2026)
- The All Saved Stoppage Reasons tab now reads from all three original sources: Shift Incharge interval records in `pp_stoppages` joined to `pp_shifts`, separately entered daily reasons in `pp_daily_stoppage_reasons`, and historical imported reason summaries in `packing_plant_historical_stoppage_reason_daily`.
- Default date range begins 24-Nov-2026 and ends on the current date. The register is paginated and combines the source rows without deduplication or rewriting. It shows source type and shift code so the origin of each entry is identifiable.
- Live source audit before this change: 176 shift-wise records dated 24-Nov-2026 through 04-Dec-2026, 1 separately saved daily reason dated 02-Dec-2026, and 0 historical imported reason records in the selected date range. Thus the current expected register count is 177.
- Administrator Edit and Remove actions operate on the original source row. Shift interval editing is limited to category and reason snapshot; the original interval start/end minutes, shift, asset and date are preserved. Daily reason editing continues through its validated daily-reason update path. Historical reason editing updates the original historical reason and hours fields.
- RLS now permits active authenticated users to read historical stoppage reason rows. Shift stoppage INSERT remains available to active admin/uploader roles, while UPDATE and DELETE are restricted to administrators. The existing daily-reason and historical admin-only mutation protections remain in force.
- No source rows were modified, merged, or deleted as part of deployment. The register only reads and normalizes source rows for display.
- Applied migrations: `20261205103000_admin_only_shift_stoppage_edits` and `20261205104500_active_user_read_historical_stoppage_reasons`; both SQL files are committed under `supabase/migrations/`.
- Authenticated portal runtime verification remains pending; verify administrator and uploader views after the portal build succeeds.

### Daily Stoppage Report includes day-wise reason-entry records (05-Dec-2026)
- The **Daily Stoppage Reason Entry** form saves reason rows in `pp_daily_stoppage_reasons`, separately from the daily stoppage report RPC's running/stoppage summary and shift/historical interval details.
- The Daily Stoppage Report presentation now appends the selected-date-range rows from `pp_daily_stoppage_reasons` to the matching business-date and packing-section group. It displays the saved category, reason, stop/restart times when supplied, and entered duration in the report's existing detail columns.
- Separately entered reason rows are appended as detail lines only. They do not alter or add to the authoritative daily running hours, daily stoppage hours, or production totals returned by the report function.
- If a selected date/section has a saved day-wise reason but no running-summary row, the report still renders that reason detail rather than hiding it behind the no-report-rows state. The daily summary fields remain blank when the source has no running-hour record.
- The report refreshes the day-wise reason source after loading the Daily Stoppage Report and after a reason is saved, edited, or removed. No existing source records are rewritten by this display integration.
- Portal source commits: `edcb6d35a1512c93dd55294acdd77cf93732c3ee` and `5990b262173706daee11ccc7cdf816b704251bd4`. Build/deployment and authenticated portal runtime verification are pending.

### Remove duplicate saved-reasons table from Day-wise Stoppage Reason Entry (05-Dec-2026)
- Removed the embedded **Saved Day-wise Stoppage Reasons** listing (Date, Section, Category, Stop Time, Restart Time, Reason, Hours, Edit/Delete actions) from the Day-wise Stoppage Reason Entry panel at the user's request.
- The day-wise reason entry form and Save/Update workflow remain available. The separate **All Saved Stoppage Reasons** register remains the central place to view and administer saved reason records.
- This is a presentation-only change; no database records, report calculations, permissions, or saved reason data were changed.
- Source commit: `8f889c7a2ee4744ac053fb0262d6cf6d6beefd18`. Build/deployment pending.


### Dedicated Daily Stoppage Reason Entry tab (05-Dec-2026)
- Moved the complete **Daily Stoppage Reason Entry** panel out of the Reports view into its own tab, positioned between **Reports** and **All Stoppage Reasons**.
- The separate tab retains the existing day-wise instructions, Business Date, Packing Section, Category, Stop Time, Restart Time, Stoppage Hours, Reason fields, and Save/Update workflow. Existing validation, interval-duration calculation, database write path, and report integration are unchanged.
- The Reports tab no longer embeds the entry form. The All Stoppage Reasons register remains a separate tab after the entry tab; its administrator edit/remove workflow continues to use the same saved-record sources.
- This is a navigation/presentation change only. No database records, calculations, permissions, or saved stoppage reasons are modified.
- Source commit: `96ac01c479661485bd40aac07110bf2537659b94`. Build/deployment and authenticated portal runtime verification pending.


### Fix Daily Stoppage Reason Entry tab rendering (05-Dec-2026)
- Corrected the tab panel's render condition: the dedicated **Daily Stoppage Reason Entry** tab must render independently of the selected report in the Reports tab. Previously, the moved panel still had the old `reportKey === "daily_stoppage"` guard, which hid the form whenever another report was selected.
- Removed only that obsolete report-selection guard. The form fields, validation, save/update handler, and database path are unchanged. The entry form now displays whenever its own tab is selected.
- Source commit: `790a05c9921626e2a35a56aa5cb60decb48dc9d8`. Build/deployment and runtime verification pending.

### Historical packer-wise stoppage reason workbook upload (05-Dec-2026)
- Added a dedicated **Historical Reason Upload** tab within Packing Plant Integrated Reports, alongside Reports, Daily Stoppage Reason Entry and All Stoppage Reasons.
- The administrator upload accepts one Excel workbook with three worksheets mapped by sheet name to Packer 1, Packer 2 and Packer 3 (Packer 1/2/3, Packer-1/2/3 and P1/P2/P3 sheet naming variants are recognized).
- Each worksheet is parsed by its Date and reason headers. Supported reasons: Mechanical Problems, Instrumentation Problems, Electrical Problems, No of Spouts not working, Bag Discharge Problems, Bag Jams, Bag Damages (including the source typo “Dammages”), Truck Loaders, Packing Bag changing, Packer Cleaning, Bucket Elevator (including “Elivator”), Feed Extraction Problem, Maintenance, Cement No Stock and Others. The Total column is checked against the sum of reason-wise hours when supplied.
- Blank/zero reason cells are not stored. Each non-zero reason/date/packer becomes a separate row in the existing `public.packing_plant_historical_stoppage_reason_daily` source table with original workbook and worksheet metadata. No new table or migration is required; existing admin-only write RLS and the unique (business_date, asset_name, stoppage_reason) constraint are reused.
- Re-upload behavior is insert-only: matching date/packer/reason records are skipped using conflict-ignore semantics; existing records and values are not overwritten. The preview shows the mapped packer, reason, hours and source worksheet before the administrator confirms.
- The All Stoppage Reasons register defaults to 01-Apr-2024 and includes historical imported reasons across the selected range while keeping Shift Incharge and daily-entry sources limited to their active period. Administrator edit/remove actions continue to operate on the original historical source rows.
- The Daily Stoppage Report appends uploaded historical reason details to the matching date/packer group without changing the authoritative daily running/stoppage totals or production values.
- Source commits: `3e0842a83bbfe778285e7a911c6b9a3210edfc44` and `f660f053567a089477e33d12a2e48d531320bd6b`. Follow-up parser validation commit: `f99b6390dfe512ded4b11417dffd7ae2a1682baf` (nonblank supplied totals must parse and reconcile; blank Total cells are ignored). Source-header alias follow-up: `21c0efe8c115ba3f5a1419921881fd8069c0be39` also recognizes the supplied spelling “Bucket Elivator”. Build, deployment and authenticated runtime verification are pending.



### Common stoppage reason annexure upload (05-Dec-2026)
- Added a dedicated **Common Reason Annexure Upload** tab, separate from the existing three-worksheet Historical Reason Upload. Administrators can download a one-sheet Excel template containing Date plus the 15 stoppage-category columns, then upload the completed workbook.
- The annexure is one row per business date and contains common descriptive text by category; it does not contain packer numbers or hours. The importer recognizes the established category header aliases, validates unique/non-future dates, and previews every matching Packer 1/2/3 row with its existing category-wise stoppage hours.
- For each date/category, the same description is attached to every existing Packer 1/2/3 category-hour row with positive stoppage hours. Descriptions with no matching category-hour record are shown as unmatched and do not create a stoppage row. Existing nonblank descriptions are skipped and never overwritten.
- Existing category labels and stoppage-hour values remain unchanged. The daily Stoppage Analysis report displays the common description as Reason for Stoppage and the preserved category as Stoppage Category. The All Stoppage Reasons register also displays the preserved category and description.
- Added nullable description and upload-provenance columns to `public.packing_plant_historical_stoppage_reason_daily`. Existing admin-only table policies remain the write authorization boundary; no RLS policy was relaxed. The uploader stores the annexure filename, administrator user ID and upload timestamp for each attached description.
- Applied migrations: `20261205120000_common_stoppage_reason_annexure` and `20261205120500_common_stoppage_reason_annexure_provenance`; matching SQL files are committed under `supabase/migrations/`.
- No existing category-hour values or reason descriptions were modified during implementation. An actual annexure workbook has not yet been uploaded, so row-level matching and authenticated portal rendering still require verification with the user's workbook after deployment.

### Historical stoppage duration Excel time conversion correction (05-Dec-2026)
- Corrected the historical stoppage reason importer so Excel time serials (fractions of a 24-hour day) are converted to decimal hours. A cell containing 00:20 now imports as approximately 0.3333 hours, 00:08 as 0.1333 hours, and 00:01 as 0.0167 hours. Explicit numeric decimal-hour cells remain decimal hours; text values in H:MM or H:MM:SS format continue to parse directly.
- The source workbook template used General formatting for time cells, which allowed Excel's underlying day fraction to be mistaken for decimal hours. The importer now recognizes fractional numeric values in General or time-formatted cells as Excel day fractions, while preserving explicit numeric formats and values of exactly 1.00 hour.
- Audited the live historical reason table by upload provenance: 7,001 rows carry the original template filename; 6,997 have stored values strictly between 0 and 1, while three values are exactly 1.00 hour and one value is 20.00 hours. All 6,997 fractional values align with whole-minute durations when interpreted as Excel day fractions. No database rows were modified as part of this source correction.
- For existing rows with the original template filename and stored duration strictly between 0 and 1, the portal now converts the legacy stored day fraction to hours for Daily Stoppage Analysis, All Saved Stoppage Reasons, common-annexure preview and administrator edit prefill. Values of 1.00 hour and 20.00 hours remain unchanged. This compatibility correction is display/edit-path only; the original database values remain intact pending explicit approval for a permanent historical data correction.
- Source commits: `e9c1d9ca76d77283c2b9b60c5113133c5ccef77d`, `baa34ca71e8d6a68c6c86219573ab8611a831562`, `665ae9e713c2a89cfa1937d5cb1b4a77a3d1fd54`, `d8edefabff558f49a3134e0b20965253d5b04a40`, and `ea77aca8e3638b92131bed1ec77374924f050407`.
- Verification: read-only Supabase queries confirmed the affected row counts and source provenance; calculation checks confirm 20 minutes = 0.3333 hours, 8 minutes = 0.1333 hours, and 1 minute = 0.0167 hours. A production portal build and authenticated browser test are still required before declaring the deployed UI verified.


### Daily Stoppage Report: reason-wise hours and Planned residual (05-Dec-2026)
- The daily stoppage calculation now reconciles each business date and packing section independently. The available stoppage balance is the daily 24-hour balance less the section's recorded running hours.
- All recorded reason durations are retained at their entered/source values. The report no longer stretches the final recorded stoppage interval to consume the full day's stoppage balance.
- After the report RPC rows are merged with separately saved Day-wise Stoppage Reason Entry records and historical reason-upload records, the portal totals the recorded reason durations. Any positive remainder of daily stoppage hours becomes one additional report detail row with Category **Planned**, Reason **No trucks for loading**, and the calculated residual duration. A zero or negative remainder does not create a Planned row.
- The calculation applies independently to Packer 1, Packer 2, Packer 3 and Bulk Loading. It does not create or alter source reason records, running intervals, running hours, production values, historical uploads or category-hour entries.
- The synthetic Planned residual is part of the shared Daily Stoppage Report row model, so it appears in both the portal report and the Stoppage Analysis Excel export. Existing reason details remain visible and unchanged.
- Applied Supabase migration `20261205140000_daily_stoppage_planned_residual_reconciliation`; committed migration source at `supabase/migrations/20261205140000_daily_stoppage_planned_residual_reconciliation.sql`.
- Portal source commit: `b92b45787807a3c6a314dd4b0bb6125b920bff88`. Migration-file commit: `e79b02eaae9d29410030d961c2d6c081aca64302`.
- Verification: Supabase confirmed the migration applied successfully. Calculation checks: 24h day - 10h running - 5h recorded reasons = 9h Planned; 24h - 12h running - 12h recorded reasons = 0h Planned row; 24h - 8h running - 4h reasons = 12h Planned. - Follow-up UI clarification commit: `8259646b4dad2ec3f25ca13450346cf3d02f3a2c`; the Daily Stoppage Reason Entry instructions now explain that the positive balance after reason-wise hours is automatically reported as Planned – No trucks for loading.
A production portal build/deployment and authenticated browser verification are still required before declaring the live UI verified.


### Historical Stoppage Duration Reconciliation Fix (05-Dec-2026)
- Root cause for the legacy workbook values: `packing_plant_historical_stoppage_reason_daily.stoppage_hours` stores Excel day-fractions for the original `Andhra_Cements_Packer_Stoppage_Reasons_Upload_Template.xlsx`. The loader correctly converts those values once when loading `allReasons`; the Daily Stoppage report then incorrectly applied the same conversion a second time when appending the historical detail rows.
- This double conversion explains the reported values exactly: 0.0208 day-fraction (00:30) became 11:59; 0.0104 (00:15) became 05:59. The correction removes the second conversion and uses the already-normalized hours value. The Daily Stoppage Analysis page and its Excel export share the same corrected `stoppageGroups` dataset.
- Independent data audit for 01-Apr-2024, Packer 1: Maintenance / packer-1 over flow = 00:30; Mechanical Problems / Air compressor low = 00:15; Others / Truck changing = 03:15; Packer Cleaning = 00:30. The correct total is 04:30, matching the supplied Excel total. Database values were read-only during this audit.
- The original source file currently has 7,001 reason rows: 6,997 fractional values, three exact 1-hour values, and one other value >=1 hour. No database hours were rewritten. Existing rows retain their stored source values.
- A second duplication issue was identified for the 214 date/asset groups shared by `packing_plant_historical_stoppage_summary_daily` and `packing_plant_historical_stoppage_reason_daily` (01-Apr-2026 through 31-Oct-2026). The SQL report RPC was emitting category-total `Historical Aggregate` detail rows while the portal separately loaded the detailed reason descriptions. The daily stoppage RPC now treats those aggregate rows only as summary carriers (zero detail duration); the portal appends the detailed reason rows once, preserving their descriptions and actual durations.
- Source fix commit: `93ca70896587ab59b7d4b62674aa71d3abd96c08`.
- Supabase migration file and applied migration: `20261205160000_daily_stoppage_historical_reason_deduplication.sql`, commit `ee2d88d58ff072904c0ff60faa0207c78815d90c`.
- This fix preserves the existing Planned residual rule: 24 hours less running hours and all distinct reason-wise stoppage durations. No reason rows, uploaded workbooks, or historical stored durations were changed.
- Verification still required: complete GitHub Actions build/deployment and authenticated browser check of 01-Apr-2024 and a sample date in the 214 historical summary groups. Do not treat source/database verification alone as proof that the live portal UI has refreshed.


### Packing Plant grade-wise production allocation priority (05-Dec-2026)
- Applied the revised grade eligibility and allocation priority to fresh Packing Plant performance calculations from 04-Dec-2026 onward. Complete historical grade-wise actual uploads through 03-Dec-2026 remain authoritative and are not rewritten or reallocated.
- Grade eligibility:
  - Packer 1: OPC only.
  - Packer 2: OPC and PPC; allocate remaining OPC after Packer 1 first, then use remaining capacity for PPC.
  - Packer 3: PPC first; only after PPC allocation, use any remaining capacity for OPC that is still unadjusted after Packers 1 and 2.
  - Bulk Loading: OPC and PPC bulk dispatch.
- Fresh bagged dispatch allocation uses the recorded running minutes and existing minimum TPH capacity basis: Packer 1/2 = 95 MT/hour; Packer 3 = 130 MT/hour. The existing daily adjustment then reconciles running and stoppage hours within each unit's available day. Bulk Loading continues to use the existing 115–120 TPH adjustment logic and its OPC/PPC bulk dispatch totals.
- The grade-wise performance report now uses the same unit totals and priority allocation. It no longer redistributes PPC onto Packer 1 or assigns OPC to Packer 3 before Packer 3's PPC requirement is met. Grade-wise running/stoppage hours are split from the allocated production totals so the grade rows reconcile to each unit's daily total.
- Live read-only allocation check for 04-Dec-2026, using uploaded dispatch and running-interval data:
  - Bagged OPC 524.00 MT: Packer 1 435.42 MT; Packer 2 88.58 MT; Packer 3 0.00 MT.
  - Bagged PPC 1,019.00 MT: Packer 2 774.33 MT; Packer 3 244.67 MT.
  - Unadjusted bagged OPC/PPC after the above allocation: 0.00 MT / 0.00 MT. No Packer 3 OPC fallback was needed on this date.
  - Bulk OPC/PPC dispatch combined: 1,065.58 MT, assigned to Bulk Loading separately.
- The 05-Dec-2026 read-only check found dispatch records but no recorded running intervals for the packers. Therefore the allocation correctly returns zero packer production until running-hour data is entered; it does not invent running hours or allocate production without a running-hour basis.
- Supabase migration applied: `20261205180000_packing_plant_grade_allocation_rules`. Matching SQL is committed under `supabase/migrations/20261205180000_packing_plant_grade_allocation_rules.sql`.
- Verification: migration application succeeded; both live function definitions contain the new Packer 1 OPC-only, Packer 3 PPC-first and Packer 3 OPC-fallback allocation clauses. A read-only allocation calculation against 04-Dec-2026 source dispatch and running intervals confirmed the amounts above. The authenticated RPC/portal UI has not been runtime-tested in this pass.


### Dedicated Historical Grade-wise Production & Running Hours Upload tab (05-Dec-2026)
- Moved **Historical Grade-wise Production & Running Hours Upload** out of the Packing Plant Performance report panel into its own **Historical Grade-wise Upload** tab in Packing Plant Integrated Reports.
- The tab is visible to administrators only and retains the existing two-header-row workbook template download, historical file selection, validation preview, calculated daily stoppage preview, and Confirm & Upload workflow. The tab is no longer dependent on selecting Packing Plant Performance in Reports.
- Historical date eligibility remains 2023 onward through 03-Dec-2026. Blank grade cells remain zero; daily stoppage remains calculated as 24:00 less combined OPC/PPC running hours; the TOTAL block is validated but not stored. Fresh entries from 04-Dec-2026 continue to use the separate TPH adjustment rules.
- This is a navigation/presentation-only change. The existing parser, validation, upload/upsert behavior, historical records, and database permissions are unchanged.
- Source commit: pending. Build/deployment and authenticated administrator/uploader visibility verification are pending.


### Employee Master: Housekeeping Helper staff category (05-Dec-2026)
- Added **Housekeeping Helper** as an additional selectable value in the Employee Master **Staff category** dropdown. Existing categories remain available and unchanged.
- The same category is accepted by the employee Excel import validation, so new or updated employee records can use Housekeeping Helper through either the manual form or the existing import workflow.
- The category continues to be stored in the existing `pp_employees.staff_category` text field. No new database column or migration is required, and existing employee records/attendance are unchanged.
- Source commit: pending. Build/deployment and authenticated Employee Master verification are pending.


### Employee Master: Housekeeping Helper database constraint fix (05-Dec-2026)
- Fixed the production database rejection of the newly added **Housekeeping Helper** staff category.
- Updated the existing `public.pp_employees_staff_category_check` constraint to allow Housekeeping Helper while retaining all seven existing allowed staff categories.
- No employee rows, attendance records, or other employee fields were modified. The existing `staff_category` column and frontend dropdown/import validation are retained.
- Supabase migration applied: `20261205103000_allow_housekeeping_helper_staff_category`; matching SQL is committed at `supabase/migrations/20261205103000_allow_housekeeping_helper_staff_category.sql`.
- Verification: the live PostgreSQL constraint was queried and confirmed to allow all eight values, including the exact `Housekeeping Helper` label. The earlier Build #539 workflow was cancelled, so the frontend category addition was not confirmed deployed at that point. The database constraint is now corrected; a new employee save through the authenticated portal still requires user-side confirmation.


### Housekeeping Helper hourly overtime in attendance (05-Dec-2026)
- Added an **Overtime Hours** entry beside each selected employee in the Attendance tab. The field is shown only for employees whose staff category is exactly **Housekeeping Helper**; other staff categories continue to save zero overtime.
- Overtime is recorded against the same employee, business date and shift attendance row, using a non-negative numeric hours value (two decimal places; the entry control supports quarter-hour increments). Existing attendance rows default to 0 hours and remain unchanged.
- Attendance Report calculates each Housekeeping Helper's cumulative overtime hours over the selected date range and reports **Overtime Days = cumulative overtime hours / 8, rounded to 2 decimal places**. For example, 4 hours = 0.50 days, 6 hours = 0.75 days, 8 hours = 1.00 day, 12 hours = 1.50 days and 15.5 hours = 1.94 days. The register totals and Excel export include both overtime hours and overtime days. Non-housekeeping employees show a dash.
- Added `public.pp_attendance.overtime_hours numeric(8,2) not null default 0` with a non-negative check constraint. Existing rows are initialized to zero by the default/backfill; attendance status, shift, duty classification and all existing attendance values are preserved. Existing attendance RLS policies remain unchanged.
- Applied Supabase migration `housekeeping_overtime_hours`; matching migration source: `supabase/migrations/20261205193000_housekeeping_overtime_hours.sql`.
- Portal source commit: `4726e8476e1013fa9c4d163fc414ac1fa03b2343`; calculation refinement commit: `f73b7c841c86667efc345d94808a044ac2b069b4`. Migration file commit: `69cc8ce4733eef507a76951e07afe920e9419496`. Authenticated attendance entry/report and Excel export testing remain pending deployment.


### Separate employee-wise Housekeeping Helper overtime entry tab (05-Dec-2026)
- Supersedes the earlier design that placed an Overtime Hours input in the normal shift Attendance Register. The Attendance section now has two inner tabs: **Attendance Register** and **Overtime Entry**. Normal attendance no longer displays an overtime input.
- The **Overtime Entry** tab has its own calendar date selector, active Housekeeping Helper employee dropdown, and From Time / To Time dropdowns in 24-hour format at 5-minute intervals (00:00 through 23:55).
- Duration is calculated automatically in minutes and displayed as hours/minutes plus decimal hours. When To Time is earlier than From Time, the entry is treated as crossing midnight. Equal From/To times are rejected. Entries are stored as exact minutes (multiples of five), avoiding decimal-hour rounding loss.
- One entry per employee per business date is allowed. Uploaders may add entries; only administrators may edit or remove saved entries. Existing attendance records and the legacy overtime-hours column are preserved; Attendance Report adds the dedicated overtime-entry minutes to any legacy overtime value and continues to calculate overtime days as total hours / 8, rounded to two decimals.
- New table: `public.pp_overtime_entries` with employee/date uniqueness, time fields, exact overtime minutes, audit fields, RLS, and role-based policies. Active users may read; administrators and uploaders may insert; administrators alone may update/delete.
- Supabase migration applied and live schema/policies verified: `20261205203000_create_housekeeping_overtime_entries`; matching migration source: `supabase/migrations/20261205203000_create_housekeeping_overtime_entries.sql`.
- Portal source commits: initial tab/functionality `81cb0fcb65ab5cdd71b02fd5fbbc3b4f51758d97`; follow-up keeps the old overtime input out of the normal attendance register and hides duplicate global date/shift controls in Attendance: `f54b9f96591a301c9260cccd9faf43a4eba0a109`. Build/deployment and authenticated entry/edit/delete/report verification are pending.


### Wage-month attendance and excess-duty calculation (05-Dec-2026)
- Wage-month period is defined from the 21st of the selected starting month through the 20th of the following month, inclusive. Example: 21-Nov-2026 through 20-Dec-2026.
- Standard wage-month attendance is 26 duty shifts per employee. Each present attendance shift is one duty day/shift for this calculation. If an employee attends two shifts on the same calendar date, both shifts count as two duties toward the 26-duty standard.
- The first 26 duties in chronological order are classified as regular duties. Any duties after the 26th are classified as excess duty / overtime days. This wage-month calculation is independent of the legacy calendar-month duty_classification / holiday extra-duty rule; existing attendance records are not rewritten.
- Added a separate Wage Month Summary tab within Attendance Report. It selects the wage-month starting month, calculates the inclusive 21st–20th range, and reports employee-wise calendar dates present, regular duties (maximum 26), excess duties and total duty shifts. It supports employee filtering and Excel export.
- Existing Housekeeping Helper time-based overtime remains separate and is displayed in its own hours/days columns. Salary-based overtime amount and salary calculations are intentionally pending review of the user's employee-wise salary workbook; no salary rate or formula has been assumed.
- Portal source commits: wage calculation logic b3117c8125dfa00da4da902812edbe038cdf5284; Wage Month Summary UI cafabfdabc095c744f4f147f124a6d6605d5caae; report tab nesting correction 8ff83720f6e6966d19b2bd3054d2c4c90703f0b1. Build/deployment and authenticated portal verification are pending.


### Wage Month Payroll and automatic excess-duty overtime (05-Dec-2026)
- Wage period: 21st of the selected starting month through the 20th of the next month, inclusive. Each present shift is one duty; two shifts on the same date count as two duties.
- First 26 duty shifts are regular. Every duty shift beyond 26 is an excess duty and automatically contributes **8 overtime hours**.
- The monthly payroll workbook is uploaded in Attendance Report → Wage Month Summary and must contain **Regular Duties** and **Overtime** sheets. Rows are matched to portal employees by Employee Code / workbook ID No.; names are not used as the key.
- Overtime hours are combined as: Overtime-sheet OT HRS + (excess duties × 8) + Housekeeping Helper hours from the separate Overtime Entry workflow. The components are shown separately in the wage report to make the calculation auditable.
- Regular wages use a maximum of 26 duty days. Basic = 90% of monthly Salary; HRA = 5%; W.A. = 5%. Each component and Other Allowance is prorated by regular duty days / 26. Gross wages = prorated Salary + prorated Other Allowance.
- Employee PF = 12% of prorated Basic; Employee ESI = ROUNDUP(0.75% of prorated Salary, 0); PT is taken from the uploaded Regular Duties sheet. Net wages = gross wages less employee PF, ESI and PT.
- OT amount = total overtime hours × ((monthly Salary + Other Allowance) / 26 / 8), following the uploaded Overtime sheet formula. Total payable = net wages + OT amount.
- Employer PF = 13% of prorated Basic; Employer ESI = ROUNDUP(3.25% of prorated Salary, 0). These are displayed/exported separately as employer contributions and are not added to employee net pay.
- The wage report and Excel export include regular wages, employee deductions, net wages, workbook OT hours, automatic excess-duty OT hours, Housekeeping Helper OT hours, total OT hours, OT amount, total payable and employer contributions.
- Source commits: initial payroll calculation `95730b4ad36cb2ffd037aa9e8c940e96339228ce`; attendance table correction `c362bc39fd81a041915ab6634c112c3ee720c84c`; final Date-wise / Wage Month table correction `a9a61ce8faebf321f1079cf569581edfb3c79a6a`. Build and live authenticated UI verification pending.

- **Housekeeping Helper wage exception (05-Dec-2026):** Pay is strictly ₹594 per distinct calendar date with a present attendance record in the wage period. Formula: distinct dates present × ₹594. This rate is all-inclusive; no salary-component proration, PF, ESI, PT, employee deductions, employer contributions, or separate overtime payment/calculation is applied to Housekeeping Helpers in the Wage Month Summary. Multiple shifts on one date still count as one paid day for this daily-rate category. Other staff continue under the 26-duty wage and excess-duty overtime rules.


### Packer-wise Stoppage Report (05-Dec-2026)
- Added a separate **Packer-wise Stoppage Report** alongside the existing Daily Stoppage Report; the existing daily report layout and calculations remain unchanged.
- The new report is grouped under Packer 1, Packer 2 and Packer 3 and follows the requested columns: Month, Date, STOPs in a Day, Stop, Start, Duration, Reason for Stoppage, Stoppage Category and Production.
- Month is displayed as MMM-YY; date as DD.MM.YYYY; clock values and duration use HH.MM display (minutes remain two digits). Historical rows without exact stop/restart times keep those cells blank; no times are inferred.
- Production is sourced from the existing daily stoppage summary for the relevant packer/date and shown only on the first stoppage row for that packer/date. Bulk Loading is not included in this packer-wise report.
- Existing saved daily reason entries and historical uploaded stoppage reasons are included, together with the calculated Planned residual where applicable. The report supports Excel export.
- Source commits: report and Excel layout `aeb8bc57353bb457d62da2d7b7a493f1ae765734`; Excel download visibility `c3e7179ed0c32d1373194f464ca577f6e81e1c5f`. Build and authenticated UI verification pending.

- **STOPs in a Day** is the count of recorded occurrences of the same stoppage reason for the same packer and date (case-insensitive reason match), not a sequential stop number. The same count is used in the on-screen report and Excel export.
- Historical reason uploads store aggregated duration by reason/date/packer and do not contain a separate incident-count field. For those aggregate-only rows, the report can count matching stored records but cannot reconstruct multiple individual incidents that were combined into one uploaded reason row; no occurrence count is invented.


### Automatic Packer Cleaning by A/B/C shift windows (07-Dec-2026)
- Running-hour entry remains day-based (00:00–24:00). Automatic cleaning derives the shift windows from those recorded intervals without changing the entry mode:
  - Shift A: 06:00–14:00
  - Shift B: 14:00–22:00
  - Shift C: 22:00–06:00 next day
- For each Packer 1, Packer 2 and Packer 3 independently, find the last running interval that ends within that shift window. If an interval continues beyond the shift boundary, do not insert cleaning at the boundary; the actual end is considered in the following shift.
- Create one automatic **Packer Cleaning** entry for 00:30 immediately after the packer's last running interval in an eligible shift. Category = **Process** and classification = **Planned**. If that packer has no running interval in a shift, skip the cleaning entry.
- Shift C checks both the start date and the following calendar date. If cleaning begins after midnight, the stoppage row is dated on the actual calendar date and is still associated with the prior date's Shift C.
- Automatic cleaning must not overlap another running interval or a manually entered stoppage. The corresponding residual **No trucks for loading** segment is split so the 30-minute cleaning period is not double-counted. Original residual rows are retained for safe recalculation when running intervals or stoppage records change.
- The rule is idempotent and recalculates when day-based running intervals, day shift records, or stoppage/reason entries are inserted, updated or deleted. It applies to day-based records from 24-Nov-2026 onward. No automatic cleaning is created for Bulk Loading.
- Supabase migrations: `20261207120000_auto_packer_cleaning_by_shift_window.sql`, `20261207123000_reconcile_auto_packer_cleaning_with_no_trucks.sql`, `20261207124500_fix_auto_packer_cleaning_residual_split.sql`, `20261207130000_auto_packer_cleaning_recompute_triggers.sql`, `20261207133000_refine_auto_packer_cleaning_time_overlap.sql`.
- Frontend loads Shift C auto-cleaning entries through the following calendar date while filtering by the originating shift date. The All Stoppage Reasons register labels automatic entries and disables manual edit/remove because their time is recalculated from running intervals. Source commits: report-range handling `2d910e242317fc5a8d61cabebd32e7a631ad5efe`; automatic-entry protection `e30ed68144f13677e312ac753dc865db33494779`.


### 06-Dec-2026 grade allocation correction (07-Dec-2026)
- Confirmed the live SQL was allocating PPC to Packer 2 before considering Packer 3, contrary to the agreed rule.
- Correct priority for new dates from 04-Dec-2026:
  1. Packer 1 receives OPC first (only).
  2. Packer 3 receives PPC first, then any remaining OPC if capacity remains.
  3. Packer 2 receives remaining OPC first, then remaining PPC.
  4. Bulk Loading receives OPC/PPC bulk dispatch.
- Both `get_packing_plant_stoppage_report(date,date)` and `get_packing_plant_performance_report(date,date)` have been patched with this same priority order. Existing min/max TPH adjustment logic remains: P1/P2 95–102, P3 130–140, Bulk 115–120. Dispatch is not fabricated; each packer's allocated grade quantity is limited by the dispatch available and its recorded-running-hour capacity.
- Live 06-Dec source data: P1 505 running minutes, P2 890, P3 155; bagged OPC 682.50 MT and PPC 1,119.00 MT. With P3 PPC-first, expected allocation is P1 OPC 682.50 MT; P3 PPC approximately 335.83 MT (155 min × 130 TPH); P2 remaining PPC approximately 783.17 MT. This leaves P3 with non-zero booked production and preserves dispatch totals.
- Database migration: `20261207143000_prioritize_packer3_ppc_before_packer2`, committed on repository main at `e7f2bc2ab5e04a9dbb54bec11711955f229890a6`. The matching migration file is on main; this source-branch note records the production rule.

- TPH precision correction: the stoppage report also returns exact adjusted running minutes internally; the performance report uses those minutes to calculate achieved TPH while continuing to display running hours to 2 decimal places. This prevents display rounding from showing values such as 95.06 or 120.01 when the adjusted target is exactly 95 or 120. Migration: `20261207150000_preserve_adjusted_running_hour_precision.sql`.

### Packer production quantity precision (11-Dec-2026)
- Dispatch-derived packer grade allocations use the established **0.50 MT / whole-MT** quantity convention whenever both daily bagged-grade dispatch totals (OPC53H and combined PPCH/PPCL/PPCSUPERL) are exact multiples of 0.50 MT.
- Within that condition, Packer 1 OPC and Packer 3 PPC are rounded to the nearest 0.50 MT without exceeding their respective grade dispatch totals; Packer 3's remaining OPC allocation is rounded down to a 0.50 MT increment; Packer 2 receives the exact remaining OPC and PPC grade quantities. This preserves the existing P1 OPC-only, P3 PPC-first, P2 residual-priority rules and exact grade-wise dispatch reconciliation.
- If either grade dispatch total is not a 0.50 MT multiple, the allocation retains the existing exact-dispatch calculation. This avoids inventing or losing dispatch quantity; such a date is a rounding exception rather than a reason to alter historical actuals.
- Bulk Loading remains at exact dispatch quantity. Running hours are recalculated from the rounded packer quantities using P1/P2 95–102 TPH, P3 130–140 TPH and Bulk 115–120 TPH.
- Historical uploaded grade-wise actuals through 03-Dec-2026 are not modified.
- Read-only validation of 04-Dec through 10-Dec-2026 confirmed both bagged grade dispatch totals are 0.50 MT multiples on every date. The rounded packer totals (P1 / P2 / P3) are:
  - 04-Dec: 367.50 / 728.00 / 447.50 MT (total 1,543.00 MT).
  - 05-Dec: 440.50 / 1,174.00 / 620.00 MT (total 2,234.50 MT).
  - 06-Dec: 587.00 / 1,034.50 / 180.00 MT (total 1,801.50 MT).
  - 07-Dec: 648.00 / 724.50 / 335.00 MT (total 1,707.50 MT).
  - 08-Dec: 639.00 / 942.50 / 352.50 MT (total 1,934.00 MT).
  - 09-Dec: 591.00 / 1,206.50 / 319.00 MT (total 2,116.50 MT).
  - 10-Dec: 599.50 / 1,754.50 / 676.00 MT (total 3,030.00 MT).
- Source migration: `20261211090000_round_packer_grade_allocations_to_half_mt.sql`. This is a feature-branch source change only until separately approved and applied to live Supabase.


## 10. Mandatory project-wide source-control rule

Every project change must be implemented in the appropriate editable source and committed to its authoritative version-controlled repository. This applies across the portal, Supabase SQL/migrations/RPCs/policies, Android app, ERP Import Helper, report calculations, business rules, tests, and operating procedures. Update this Master Source of Truth whenever an approved business rule or workflow changes. Chat-only, local-only, temporary-preview-only, or undocumented manual database changes are not complete deliverables. Follow [PROJECT_WIDE_SOURCE_CONTROL_RULE.md](PROJECT_WIDE_SOURCE_CONTROL_RULE.md) for the required workflow, validation, release-status reporting, and Production protections.
