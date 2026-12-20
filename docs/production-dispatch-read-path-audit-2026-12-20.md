# Production dispatch read-path audit — 20 December 2026

## Scope and safety

Read-only audit of the Production Supabase project `arimgpcocnbuumwfxkmp`, the current report RPC definitions, and the Android source at commit `a3936254cb7714387cc1e64d7254f598346d7ec1` (version 2.1.9).

No Production data, schema, RPC, RLS policy, grants, live portal, APK release, or scheduled Import Helper settings were changed. This document is an engineering audit, not an approved deployment.

## Confirmed helper-to-database path

The scheduled helper's recent dispatch uploads are present in the Production current-source tables. The database audit found the current cement and clinker datasets updated through 20-Dec-2026. This confirms receipt by Supabase, but does not guarantee every report reads those tables.

## Confirmed report read paths

| RPC | Current Production source observed | Finding |
|---|---|---|
| `get_invoice_wise_report_v2` | `private.cement_dispatch_details` | Reads current cement source |
| `get_state_district_report` | `private.cement_dispatch_details`, `private.clinker_dispatch_invoices` | Reads current invoice sources |
| `get_month_wise_yearly_report` | `private.report_saved_lines` | Legacy source for cement and clinker totals |
| `get_trade_non_dispatches` | `private.report_saved_lines`, with cement detail enrichment | Mixed/legacy base |
| `get_transporter_dispatch_report` | `private.report_saved_lines`, cement transporter enrichment | Legacy base for both cement and clinker |
| `get_transporter_day_wise_report` | `private.report_saved_lines`, cement detail enrichment | Legacy base |
| `get_under_loading_report` | Latest `kind='allocated'` snapshot in `private.report_saved_lines` | Does not read current under-loading snapshot |
| `get_clinker_customer_report` | `private.report_saved_lines`, with clinker invoice enrichment | Legacy base |

The Android 2.1.9 source calls these same RPCs for Month-wise/Yearly, Trade-Non-Dispatches, Transporter-wise, Transporter Day-wise, Under-Loading, and Clinker Customer-wise reports. The client is therefore dependent on the server RPC definitions; changing Android display code alone cannot correct stale backend sources.

## Quantified Production discrepancies

The following are direct read-only aggregates, not a reconciliation or repair:

### Cement FY 2026–27 through 20-Dec-2026

| Product | Current `cement_dispatch_details` MT | Legacy `report_saved_lines` MT | Current minus legacy MT |
|---|---:|---:|---:|
| OPC53B | 302,208.39 | 300,731.01 | 1,477.38 |
| OPC53H | 198,675.55 | 198,166.05 | 509.50 |
| PPCB | 27,118.88 | 26,906.26 | 212.62 |
| PPCH | 280,729.95 | 280,127.95 | 602.00 |
| PPCL | 9,755.50 | 9,755.50 | 0.00 |
| PPCSUPERL | 868.00 | 860.50 | 7.50 |

The total difference across these six cement product codes is 2,809.00 MT. These totals are raw source aggregates; the report's cancellation and classification rules must be applied consistently before treating them as final report totals.

### Clinker FY 2026–27 through 20-Dec-2026

- Current `clinker_dispatch_invoices`: 8,643 rows, 313,139.34 MT.
- Legacy `report_saved_lines` (CLN/CLINKER): 10,436 rows, 377,793.79 MT.
- Difference: 64,654.45 MT, with legacy higher.

This is a material mismatch. Do not simply union or add these sources. The cutover boundary and invoice-level duplicate/cancellation logic must be established first. The current authoritative clinker table begins 01-Apr-2026; historical pre-FY-2026–27 clinker records may still require the legacy history.

### Under-Loading latest snapshot

- Current `dispatch_under_loading_current`: 50 rows, 1,473.00 MT.
- Latest legacy allocated snapshot in `report_saved_lines` (report date 20-Dec-2026): 36 rows, 1,128.00 MT.
- Difference: 14 rows and 345.00 MT.

The current snapshot is not the same as the latest legacy snapshot. The report should be reconciled against packslip keys and status before switching the RPC.

## Required correction design

1. Define the canonical dispatch date and FY cutover for each source. Do not assume invoice date and dispatch date are interchangeable.
2. Use current cement invoice details for the date range they authoritatively cover, preserving the existing line-key/invoice matching and cancellation exclusions.
3. Use current clinker invoice details from 01-Apr-2026 onward only after invoice-level reconciliation; preserve the appropriate historical source before that boundary.
4. Rebuild Month-wise/Yearly from the canonical cement + clinker source sets, preserving existing product buckets and FY month labels.
5. Rebuild Trade-Non-Dispatches and transporter reports from canonical invoice-level sources, retaining enrichment/fallback rules, transporter aliases, and viewer date/report permissions.
6. Rebuild Under-Loading from the current snapshot using `packslip_key`, latest-file semantics, and existing status rules. Reconcile all 50 current rows against legacy records before replacing the old RPC.
7. Validate RPC output against direct SQL aggregates for selected dates and FY totals; verify cancellation exclusions, split clinker invoices, duplicate invoices, blank transporter/customer fallbacks, and viewer date restrictions.
8. Update portal and APK only to preserve/use the stable RPC response contracts. Do not create parallel client-side calculations.

## Release blockers / next validation

- The live Production ChatGPT Site is not established as being served by this replacement repository. This repository's README describes the replacement portal as independent from the active live site. Source changes here do not prove a live-site update.
- RLS/security findings require a separate policy audit. Do not broadly enable RLS or change grants as part of this report-source correction without exact policies and regression tests.
- No Production migration or APK release is authorized by this audit. Any SQL migration must be reviewed, tested against a non-Production copy or controlled test fixture, and separately approved before applying to Production.
