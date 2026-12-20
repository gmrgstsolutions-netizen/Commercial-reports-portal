# Andhra Cements Commercial Reports — Production Reporting Baseline

Status: development safeguard / audit baseline only. This document does not authorize a Production deployment, database migration, portal replacement, APK release, or scheduled-task change.

## Source and environment boundaries

- Reference source: `starter/andhra-cements-portal` on `source-import/ starter-portal-2026-11-21`.
- Active Production Supabase project: `arimgpcocnbuumwfxkmp`.
- This starter is not verified as the currently live Production portal. Preserve the existing live portal and URL until full parity testing and explicit approval.
- Staging migration remains paused. Do not use Staging or Vercel for this work.
- Do not interrupt the existing 30-minute Production Import Helper.
- Production data and schema are not to be changed as part of this source safeguard.

## Historical coverage requirement

All portal and Android report views must support available historical data from **1 April 2023 through the latest available Production date**. Do not fabricate dates or zero-fill missing source records. Date access must continue to respect each viewer's report permissions.

Financial-year calculations must use 1 April as the financial-year start. Monthly, financial-year-to-date, and date-range filters must be consistent across the portal and APK.

## Business/reporting rules to preserve

### Dispatch
- One row per invoice in invoice-level reporting.
- Cement and Clinker remain separate; CLN/CLINKER must not be counted as cement.
- Exclude only invoices with a matching cancellation record having a nonblank `invoice_type`; blank/unclassified cancellation rows do not cancel dispatch.
- Preserve Trade / Non-Trade details and available invoice enrichment fields.
- Do not round source quantities.
- Under Loading must use the latest valid data, except packslips already represented in Cement/Clinker dispatch.
- Block duplicates.
- Shift Incharge: Nagabhushana Guntreddi.
- Display upload/report timestamps in IST.

### Weighbridge
- Preserve External Raw Material, Cement, Clinker, and Scrap classifications.
- Completed transactions require first and second weights; pending transactions have first weight only.
- Net/completed weight is based on the two weighments; units are MT.
- Preserve raw-material receipt, pending, outside-gate, and transaction-level views.

### Packing Plant
- Preserve P1/P2 target 100 ±1 (UI acceptance 95–102), P3 target 135 ±2, and Bulk target 118 ±2.
- Units: P1=120, P2=120, P3=240.
- Cleaning is recorded after A/B/C.
- Historical 5-minute time convention applies from 04-Dec onward; historical records through 03-Dec retain their existing convention.
- Stoppage reason selections must be persisted exactly; do not replace user-selected reasons with a hardcoded default.

### Packing bags
- Opening balance on 1 April: total 33,029 NOS (OPC Yellow 154; PPC Yellow 12,324; PPC Laminated Yellow 20,551; Whites 0).
- Consumption: MT × 20.
- Damage rates: 0.04% OPC/PPC; 0.10% laminated/PPCSUPER.
- If OPC white bags are exhausted, grey bag consumption starts immediately; stock must not become negative.

## Production data-source findings (read-only audit)

- Dispatch authoritative sources include `private.cement_dispatch_details` and `private.clinker_dispatch_invoices`.
- `public.get_state_district_report(date)` was inspected and reads those invoice tables, excludes clinker from cement totals, excludes only matching nonblank cancellation types, and applies viewer date access.
- Production contains matching report RPCs for the Dispatch, Weighbridge, Scrap Sales, Packing Plant, and Packing Bag report areas checked during the audit.
- Recent verified invoice-table totals at the time of audit:

| Date | Cement MT | Clinker MT |
|---|---:|---:|
| 18-Dec-2026 | 2,908.64 | 1,323.46 |
| 19-Dec-2026 | 4,591.92 | 1,667.06 |
| 20-Dec-2026 | 2,709.18 | 1,253.60 |

- Earlier audit found that some recent invoice data was not mirrored into legacy `public.report_uploads` / `private.report_saved_lines`. Report modules must use the correct authoritative source and must not silently depend on missing legacy upload metadata.
- The Packing Plant starter save flow was found to classify interval gaps as Planned / No trucks for loading regardless of selected gap reason. This must be fixed and regression-tested before adoption.
- The starter README identifies the app as a separate starter/replacement and says parity work remains; it is not proof of the live portal's source.

## Required release gates

1. Audit every report's source tables, RPC signature, filters, totals, columns, date range, and role/date permission checks against Production.
2. Confirm actual available historical coverage from 1 April 2023 for each report; identify genuine gaps rather than synthesizing records.
3. Correct source defects, including Packing Plant stoppage reason persistence.
4. Test portal and APK outputs against the same Production read-only expected totals.
5. Validate Admin, Uploader, Dispatch Uploader, Weighbridge Uploader, and Viewer access.
6. Keep changes on development branches and reviewable pull requests.
7. Do not merge, deploy, replace the live portal, alter Production schema/data, release APKs, or change the scheduled Import Helper without explicit user approval.

## Change log

- Initial safeguard: captured historical coverage requirement, reporting rules, Production data-source findings, known defects, and release boundaries.
