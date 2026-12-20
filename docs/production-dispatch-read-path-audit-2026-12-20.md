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


## Second-pass findings — RPC contracts and cancellation handling

Read-only inspection of the live Production function bodies and Android 2.1.9 source added the following details.

### Stable Android response contracts

The Android client consumes these JSON keys directly. A backend correction should retain them unless both client versions are deliberately updated and released:

| RPC | Required response shape consumed by Android |
|---|---|
| `get_month_wise_yearly_report` | `title`, `fy_start`, `rows[]` with `month_label`, `opc_bulk`, `opc_packed`, `opc_total`, `ppc_bulk`, `ppc_packed`, `ppc_laminate`, `ppc_total`, `total_cement`, `clinker`; `totals` with the same numeric fields |
| `get_trade_non_dispatches` | `month`, `regions[]` with `state_name`, `district_name`, `dlr`, `dtr`, `godown`, `ins`, `msp`, `grand_total` |
| `get_transporter_dispatch_report` | `report_date`, `fy_start`, `cement_rows[]`, `cement_totals`, `clinker_rows[]`, `clinker_totals`; cement row key `transporter`, clinker row key `transporter_code`, both with on-date/MTD/YTD quantities |
| `get_transporter_day_wise_report` | `report_date`, `products[]`, `rows[]` with `state`, `district`, `transporter`, `cement_quantities`, `cement_total`, `clinker_qty`, and `totals` |
| `get_under_loading_report` | `report_date`, `rows[]` with `state_name`, `district_name`, `order_no`, `customer_name`, `truck_no`, `clinker`, `opc53b`, `opc53h`, `ppcb`, `ppch`, `total` |
| `get_clinker_customer_report` | `report_date`, `fy_start`, `uom`, `rows[]` with `customer_name`, on-date/MTD/YTD quantities, and `totals` |

Android source inspected: `gmrgstsolutions-netizen/sales-dispatch-reports-android`, branch `fix/production-dispatch-live-dates-apk`, `MainActivity.java` blob `c098e13fa32a02798fb3dcf3fe288bc1af66c95f`. The relevant report loaders call the RPCs above and parse the listed keys; this is evidence of the client contract, not evidence that a particular APK is installed on a device.

### Cancellation consistency defect

The current Production function bodies do not apply cancellation handling consistently:

- `get_month_wise_yearly_report` compares normalized uppercase/trimmed invoice values on both sides.
- `get_clinker_customer_report` also uses normalized uppercase/trimmed comparison.
- `get_trade_non_dispatches` compares `cancelled_dispatch_invoices.invoice_no` directly to an uppercased/trimmed source reference. Lowercase or padded values in the cancellation table can therefore evade the exclusion.
- `get_transporter_dispatch_report` and `get_transporter_day_wise_report` currently have no cancelled-invoice exclusion in their source CTEs.

This is a correctness issue independent of the stale-source issue. A replacement should use one shared normalized invoice identity rule and apply it consistently to both cement and clinker, while retaining the appropriate report-date semantics. First quantify affected rows; do not assume all cancellations are represented in the legacy source.

### Source column inventory confirmed

- `private.cement_dispatch_details`: `invoice_no`, `dispatch_date`, `product_code`, `qty`, `sales_channel`, `transporter_code`, `transporter_name`, `district_name`, `state_name`, `line_key`, `customer_name`, `vehicle_no`, and financial fields.
- `private.clinker_dispatch_invoices`: `invoice_no`, `invoice_date`, `dispatch_date`, `product_code`, `qty`, `vehicle_no`, `source_key`, customer/order/transporter fields, location fields, and `source_file_name`.
- `private.report_saved_lines`: `line_key`, `report_date`, `product_code`, `product_name`, `kind`, `qty`, `truck`, `source_ref`, `carrier_code`, location/order/customer fields.
- `private.dispatch_under_loading_current`: `packslip_key`, `packslip_no`, `packslip_date`, `truck_no`, order/customer/location fields, `qty`, `item_code`, carrier fields, `packslip_status`, `source_key`, source row/payload, and upload timestamp.

### Implementation decision

Do not patch Android presentation code for these discrepancies. The Android report renderers already consume the server JSON contracts; the stale and inconsistent data selection is in the Production RPC definitions. The next engineering deliverable should be a reviewed SQL proposal plus reconciliation/regression queries, not an APK-only change. Keep all RPC permissions, viewer date checks, report keys, and response JSON keys unchanged unless separately proven necessary.


## Third-pass reconciliation checks

Additional read-only checks on Production, limited to 01-Apr-2026 through 20-Dec-2026:

- Current cement source: 35,296 rows, no blank invoice numbers, and no duplicate excess by normalized invoice number.
- Current clinker source: 8,643 rows, no blank invoice numbers, and no duplicate excess by normalized invoice number. All rows in this period are product code `CLN`.
- The current cancellation table contains 929 rows; all 929 invoice values are already canonical uppercase/trimmed values.
- Of the current cement source rows, 846 rows match a cancellation record, representing 19,732.90 MT. The current clinker source has no cancellation matches in this period.
- This confirms that cancellation exclusion is material for cement. In particular, transporter-wise and transporter day-wise RPCs currently omit the cancellation exclusion, so their legacy-source output cannot be considered cancellation-safe.

Under-Loading key check:

- The current snapshot has 50 unique `packslip_key` values.
- Of the 36 rows in the latest legacy allocated snapshot (20-Dec-2026), 29 rows can be matched to a current packslip key by the tested legacy `source_ref` / `order_no` comparison; 7 do not match under those tested keys.
- The simple key check is not sufficient to decide which records should be included. A proper comparison still needs packslip number, truck, order, item/product mapping, quantity, and status, including duplicate/multi-item packslips.

These checks strengthen the source-switch case but do not justify a live RPC replacement. The new source tables appear internally unique by invoice in the audited period; they still need invoice-level comparison to legacy history and business-rule validation before cutover.


## Fourth-pass implementation draft — source reconciliation and RPC proposal

Read-only inspection of the live Production function bodies was completed for the six report paths: the five public RPCs below and the private data helper called by the Clinker Customer report.

- `public.get_month_wise_yearly_report(integer)`
- `public.get_trade_non_dispatches(date)`
- `public.get_transporter_dispatch_report(date)`
- `public.get_transporter_day_wise_report(date)`
- `public.get_under_loading_report(date)`
- `private.clinker_customer_report_data(date)` (called by the public `get_clinker_customer_report(date)` wrapper)

### Refined source reconciliation

A direct switch from legacy to current tables would drop legitimate rows. The implementation draft therefore uses current rows plus legacy rows that have no matching current record, with separate matching keys for cement and clinker.

**Cement, 01-Apr-2026 through 20-Dec-2026 (latest repeated read-only check):**
- Legacy invoiced source: 35,059 rows.
- Current cement source: 35,308 rows.
- Legacy-to-current matches: 35,056 rows — 30,053 by nonblank `line_key`, and a further 5,003 by normalized invoice number.
- Three legacy rows remain unmatched and are retained by the draft.
- All 35,056 matched rows have identical dispatch date, product code and quantity.
- Current source has 252 rows not present in the legacy set; these are retained as new current rows.
- Current cement source has 35,296 rows in an earlier check; the latest read-only check returned 35,308. This is consistent with ongoing uploads and is why the 30-minute Production import schedule must remain undisturbed.
- The audited cancellation check returned 846 cancelled cement invoices / 19,732.90 MT. The RPC draft applies the normalized cancellation exclusion to current and legacy invoice references.

**Clinker, 01-Apr-2026 through 20-Dec-2026:**
- Current dedicated source: 8,643 rows.
- Legacy source: 10,436 rows.
- Exact composite matching by dispatch date + quantity + normalized vehicle number found 8,614 common rows, 1,822 legacy-only rows and 29 current-only rows.
- Neither source had duplicate composite keys in this audited period.
- The hybrid source query preserves the legacy-only rows and adds the 29 current-only rows. It reproduces legacy monthly totals through November; December adds the 29 new current-only rows (current 31,402.34 MT versus legacy 30,375.98 MT, a +1,026.36 MT difference).
- Current clinker had no cancellation matches in the audited period.
- This composite key is a proposed reconciliation key; it must be rechecked on future uploads and against a representative test fixture before deployment.

**Under-Loading:**
- Latest current upload timestamp observed in the follow-up check: 20-Dec-2026 11:47:50 UTC.
- Latest snapshot: 48 rows, 48 unique packslip keys, four item codes (CLN, OPC53B, OPC53H, PPCH), 1,368.50 MT. No blank item codes were found; PPCB was absent in this file.
- An earlier snapshot at 11:16:31 UTC contained 50 rows / 1,473.00 MT. The newer upload supersedes it; report logic must always select the latest upload timestamp.
- The draft selects the latest current upload timestamp and pivots the current item codes into the existing response fields. Fixture Test C uses two upload timestamps and confirms that only the newer snapshot is selected; it is a query-pattern fixture, not execution of the actual RPC.

### Source-controlled implementation files

- Proposed function replacements (five public RPCs plus the private Clinker Customer data helper): [20261220_corrected_dispatch_report_rpcs_DRAFT_NOT_FOR_EXECUTION.sql](sql-drafts/20261220_corrected_dispatch_report_rpcs_DRAFT_NOT_FOR_EXECUTION.sql)
- Read-only source regression checks: [dispatch-rpc-source-regression.sql](sql-drafts/dispatch-rpc-source-regression.sql)
- Isolated temporary-table fixture tests (not executed): [dispatch-rpc-fixture-tests.sql](sql-drafts/dispatch-rpc-fixture-tests.sql)

The SQL proposal retains the current public function signatures, JSON response keys, viewer date checks, report permission keys, `SECURITY DEFINER` attributes and search paths. It preserves legacy cement enrichment for historical unmatched rows and the existing transporter alias normalization. The private Clinker Customer helper remains `SECURITY INVOKER`.

### Status and remaining gates

- Source draft committed to this feature branch only; no Production SQL was executed.
- No Production function, schema, table, RLS policy, grant, data, portal, APK, or Import Helper scheduler was changed.
- The SQL has not yet been run as DDL against a non-Production database. Syntax/runtime validation with representative authenticated viewer/admin claims remains required before any deployment approval.
- The Android 2.1.9 JSON contract remains the target; response-level regression against the actual Android parser remains required.
- Under-Loading latest-file replacement and the clinker composite-key match require fixture testing.
- These files are a reviewed implementation proposal, not a migration ready for Production execution.


### Additional clinker-source triangulation

The follow-up source audit found 129 rows / 4,645.84 MT with product code CLN inside `cement_dispatch_details`. These are not cement quantities and must not be added to cement report totals. Their identities were reconciled against the dedicated clinker and legacy sources:

- 50 of the 129 rows match `clinker_dispatch_invoices` by normalized invoice number; all 50 have the same dispatch date and quantity.
- The remaining 79 rows (2,842.82 MT) are absent from the dedicated clinker table but each matches a legacy `report_saved_lines` clinker row by invoice number, dispatch date and quantity.
- Therefore, the existing hybrid clinker source (dedicated current clinker rows plus legacy clinker rows unmatched by date + quantity + normalized truck) already retains the 79 rows and does not require adding `cement_dispatch_details.CLN` as a third additive source.
- Do not count those 129 CLN rows in cement. Do not union them into clinker without invoice-level de-duplication; doing so would duplicate the 50 rows already in the dedicated source and the 79 already represented by legacy rows.

The reconciliation key is now triangulated across all three sources for this observed snapshot. Repeat the check after later imports because the source files continue to update.



### Follow-up field-completeness checks and draft refinements

- Current cement FY rows have populated transporter names and sales channels; 64 rows have no district value and none of those 64 had a district value in the matched legacy row. The Trade Non-Dispatch draft now labels missing dimensions explicitly as `UNMAPPED STATE`, `UNMAPPED DISTRICT`, or `UNMAPPED CHANNEL` rather than emitting null group labels.
- Dedicated clinker source has 8,643 FY rows, but only 929 have transporter code, state and district populated; customer name is populated on all 8,643 rows.
- In the 8,614 date + quantity + normalized-truck matched clinker legacy rows, 1,675 rows have state/district values in legacy where the dedicated current row is blank. The day-wise RPC draft now falls back to those matched legacy state/district values. Legacy carrier code does not fill a blank current transporter code in the matched set (zero rows).
- The monthly totals CTE was also aligned with the monthly report CTE: the cement invoice fallback match is constrained to the same dispatch date and cement product class. This avoids a match on an invoice key outside the same report date/source class.
- These metadata checks do not change quantities; they improve the grouping dimensions while preserving the current-source quantity as authoritative.


## Fifth-pass validation — Android parser, function attributes, and latest Production upload

Read-only follow-up at approximately 20-Dec-2026 17:58 IST:

### Android 2.1.9 response-contract check

The editable Android source at `app/src/main/java/com/bhushan/salesdispatch/MainActivity.java` on branch `fix/production-dispatch-live-dates-apk` was inspected at the report renderers, not just the RPC call sites. The SQL draft's output keys align with the fields consumed by the Android parser:

- Month-wise: `title`, `fy_start`, `rows`, `totals`; each row uses `month_label` and the nine numeric product/total keys.
- Trade Non-Dispatches: `regions[]` with `state_name`, `district_name`, five channel quantities and `grand_total`.
- Transporter-wise: `cement_rows[]` / `clinker_rows[]`, their matching totals objects, and the respective `transporter` / `transporter_code` labels plus on-date/MTD/YTD values.
- Transporter Day-wise: `products[]` with `product_code` and `product_name`; `rows[]` with `state`, `district`, `transporter`, `cement_quantities`, `cement_total`, and `clinker_qty`; `totals` with cement and clinker totals.
- Under-Loading: `rows[]` with `state_name`, `district_name`, `order_no`, `customer_name`, `truck_no`, `clinker`, `opc53b`, `opc53h`, `ppcb`, `ppch`, and `total`.
- Clinker Customer-wise: `rows[]` with `customer_name`, `on_date_qty`, `mtd_qty`, `ytd_qty`, plus the same three keys in `totals`.

This is a source-level field-name comparison. It is not an Android build, runtime response test, or device-install verification.

### Existing Production function attributes

Read-only catalog inspection confirmed the existing identities and security attributes for all six public report functions and the private helper:

- Public functions retain their existing signatures and return `jsonb`; owner is `postgres`, volatility is `STABLE`, `SECURITY DEFINER` is true, and search_path is `pg_catalog, public, private`.
- `private.clinker_customer_report_data(date)` is owned by `postgres`, returns `jsonb`, is `STABLE`, remains `SECURITY INVOKER`, and has the same search_path.
- The draft reproduces those attributes and signatures. Function grants/ACLs were not audited in this pass and remain a separate pre-deployment check.

### Newer live Under-Loading snapshot

The latest read-only Production query now returns a newer upload than the earlier 11:47:50 UTC snapshot recorded above:

- Latest `uploaded_at`: `2026-12-20 12:19:02.015973+00` (17:49:02 IST).
- 62 rows and 62 distinct `packslip_key` values.
- All 62 rows have `packslip_status = Allocated`.
- All 62 packslip dates are 20-Dec-2026.
- Total quantity: 1,653.50 MT.
- No other status rows were present in that latest upload.

This confirms the source is still changing during normal Production imports. The SQL draft correctly uses `max(uploaded_at)` rather than hard-coding a row count or total. Re-run source reconciliation immediately before any future approval/deployment; the earlier 48-row/1,368.50 MT snapshot is historical, not the latest state.

### Validation limitations and release gates

- No local PostgreSQL server/client or PostgreSQL parser was available in the execution environment; the temporary-table fixture SQL was inspected but not executed.
- No DDL was run against Production or staging.
- No authenticated viewer/admin RPC runtime tests, grants/ACL comparison, or Android build/parser integration tests have been completed.
- No Production portal, APK, helper schedule, database function, schema, data, RLS, or grant was changed.
- Staging remains paused; Production 30-minute imports remain undisturbed.

The corrected SQL remains a draft pending isolated PostgreSQL execution, authenticated role tests, ACL review, and final pre-deployment source reconciliation.


### Existing function EXECUTE ACLs

A read-only `aclexplode` / `has_function_privilege` check was completed for the six public RPCs and private helper:

- `get_month_wise_yearly_report`, `get_trade_non_dispatches`, and `get_under_loading_report`: explicit EXECUTE for `postgres`, `authenticated`, and `service_role`; no `anon` EXECUTE.
- `get_transporter_day_wise_report` and `get_transporter_dispatch_report`: explicit EXECUTE for `postgres`, `anon`, `authenticated`, and `service_role`.
- `get_clinker_customer_report`: explicit EXECUTE for `postgres`, `authenticated`, and `service_role`; no `anon` EXECUTE.
- `private.clinker_customer_report_data(date)`: explicit EXECUTE for `postgres` only; `anon`, `authenticated`, and `service_role` do not have EXECUTE.

The SQL draft contains no GRANT or REVOKE statements. `CREATE OR REPLACE FUNCTION` is intended to preserve existing ownership and ACLs; the exact ACLs above must be rechecked after any approved application. Do not add broad grants or revoke existing privileges as part of this correction. The two transporter public RPCs currently permit anon-level function EXECUTE, but their function bodies still contain profile/auth checks; this audit records the existing state and does not change it.


### Clinker customer enrichment identity tightened

A final source review compared the draft's Clinker Customer helper with the live helper. The original helper enriched legacy rows by joining the current clinker table on invoice number alone. In the new hybrid query, legacy rows are retained only when they do not match a current row by dispatch date + quantity + normalized vehicle. Keeping an invoice-only enrichment join could therefore attach customer metadata from a different dispatch/date if invoice values were reused or inconsistent.

The draft now constrains that enrichment join to the same composite dispatch identity (dispatch date, exact quantity, normalized vehicle) used by the hybrid de-duplication predicate. This prevents cross-dispatch customer attribution. It does not alter quantities or the JSON response contract. Because this is a source change after the initial review, it still requires isolated SQL execution and regression testing before approval.


The Production read-only quantification of the old invoice-only customer join found 2,575 legacy/current invoice-number join pairs for the audited period. Only 34 pairs also matched dispatch date + quantity + normalized vehicle; 2,541 pairs had a dispatch-date mismatch. Quantity and normalized vehicle matched for the reported invoice-join pairs, but date did not. This materially validates the composite-key safeguard: invoice number alone is not a safe customer-enrichment key for this source. The draft now uses the full composite identity. The result is an audit of potential cross-date metadata association, not proof that every affected legacy row displayed a wrong customer; actual output impact requires isolated execution/comparison.


### Cement legacy metadata join hardening

A read-only Production comparison of legacy invoiced cement rows against current cement source returned:

- 30,053 line-key join pairs; zero dispatch-date mismatches and zero cement/clinker source-class mismatches.
- 15,550 normalized-invoice join pairs; zero dispatch-date mismatches and zero source-class mismatches.
- No duplicate nonblank current cement line keys and no duplicate normalized current cement invoice numbers in the audited current source.

Although no mismatch was observed in this snapshot, the draft's legacy metadata enrichment joins are now explicitly constrained by dispatch date and cement product class, with normalized invoice comparison for the invoice fallback. This keeps the enrichment predicate aligned with the de-duplication/source-selection predicate and protects future imports from accidental cross-date or cross-class metadata association.

The isolated fixture file now includes Test D, which verifies that same-date cement metadata matching rejects a same-key row from another date and rejects a clinker-class row. Fixture Tests A–D remain unexecuted because no local PostgreSQL runtime/parser is available in the current environment.


### Trade Non-Dispatches legacy dimension normalization

The latest draft review found that the legacy fallback path used `nullif(value,'')` before trimming state/district values, and did not uppercase/trim legacy sales channels. A whitespace-only state or district could therefore bypass the intended fallback, and padded/lowercase channel text could fail the DLR/DTR/GODOWN/INS/MSP bucket comparisons.

The draft now normalizes each legacy state, district and channel value with `upper(btrim(...))` before empty-value fallback. Blank line keys and blank invoice references are explicitly prevented from joining current cement rows. This avoids accidental empty-key enrichment/fan-out if a future source contains blank identifiers.

Read-only Production checks for the current cement table found 100 blank line keys and zero blank invoice numbers. The audited legacy cement rows had zero blank line keys, so the blank-key guard does not change the observed current-period match population. Current channel values were observed as INS, DLR, GODOWN, DTR, MSP and blank; the normalized fallback preserves the five supported buckets and labels missing channel metadata as UNMAPPED CHANNEL.

An isolated fixture Test E now verifies whitespace-only state fallback and padded district/channel normalization. The fixture suite contains five DO blocks with matching dollar-quote delimiters and a final ROLLBACK. This is a static structure check only; none of the fixture tests have been executed in PostgreSQL.


### Latest Under-Loading item-code coverage

A further read-only query grouped the 62 rows in the latest Production upload by item code:

- CLN: 14 rows / 496.00 MT
- OPC53B: 26 rows / 719.50 MT
- OPC53H: 9 rows / 158.00 MT
- PPCH: 13 rows / 280.00 MT

These four supported codes account for all 62 rows and exactly 1,653.50 MT. No unexpected item code was present in the latest snapshot, so the current pivot columns account for the complete observed quantity. PPCB was absent from this upload; the draft still returns its existing PPCB response field as zero.


## Sixth-pass Production dashboard sync audit — 20-Dec-2026

This pass investigated the four reported symptoms against the live Production function definitions, current source timestamps, and the Android/portal source. It was read-only.

### Confirmed latest-source timestamps

| Production object | Rows | Latest timestamp (UTC) | Latest business date |
|---|---:|---|---|
| `public.report_uploads` | 1,349 | 20-Dec 10:35:47 | — |
| `private.cement_dispatch_details` | 123,080 | 20-Dec 12:19:00 | 20-Dec |
| `private.clinker_dispatch_invoices` | 8,646 | 20-Dec 12:19:01 | 20-Dec |
| `private.dispatch_under_loading_current` | 62 | 20-Dec 12:19:02 | 20-Dec |
| `public.packing_bag_usage_uploads` | 1,160 | 03-Dec 09:17:42 | 18-Nov |

The Android 2.1.9 upload banner calls `get_latest_data_upload_details()`. The live RPC currently calculates dispatch time only from `max(public.report_uploads.uploaded_at)`, so it cannot show the later updates in the dedicated cement, clinker and under-loading sources. The exact live values above confirm why the banner is behind the latest helper upload.

### Clinker customer report

The live `private.clinker_customer_report_data(date)` still starts its `lines` CTE from `private.report_saved_lines`. It enriches from `private.clinker_dispatch_invoices`, but it does not use the dedicated table as the current-source quantity base. The already committed six-RPC draft contains a hybrid current-clinker + unmatched-legacy helper while preserving the Android JSON keys. That draft has not been applied to Production.

### Packing-bag consumption

The live `private.packing_bag_usage_daily(date,date)` still derives `dispatch_daily` from `private.report_saved_lines` and only joins `private.cement_dispatch_details` for sales-channel metadata. The actual usage upload table ends at 18-Nov-2026. The current dedicated cement source has later dispatch updates, but those rows are not the quantity base of the live bag calculation. The 17-Dec bag migration in the repository also still contains the legacy base, so it must be superseded by a new reviewed source change rather than assumed to have fixed this path.

The new draft changes only the dispatch input CTE to use `cement_dispatch_details.dispatch_date`, `invoice_no`, `product_code`, `qty`, and `sales_channel`. It retains the actual-upload historical cutoff, cancellation exclusion, bag-type product/channel mapping, damage calculation, and OPC White-to-Grey fallback recursion.

### Daily stoppage production quantity

The live `get_packing_plant_stoppage_report(date,date)` uses current `cement_dispatch_details` for dispatch quantities and allocates production against Packing Plant shift/run records. The read-only Production check found `pp_shifts` rows for 17, 18 and 19-Dec (D shift), but no `pp_shifts` row for 20-Dec. There are dispatch rows dated 20-Dec, but no valid shift/run basis for assigning that day's quantity to Packer 1, Packer 2, Packer 3 or Bulk. The portal additionally gates packer-wise production display on a running record. This is a missing operational shift-data issue for 20-Dec, not a stale cement dispatch source. Do not fabricate per-packer quantities; enter/verify the actual shift/run record through the authorized Packing Plant workflow.

### Source-controlled repair proposal

- New proposal: [20261220_production_dashboard_sync_repairs_DRAFT_NOT_FOR_EXECUTION.sql](sql-drafts/20261220_production_dashboard_sync_repairs_DRAFT_NOT_FOR_EXECUTION.sql)
- It contains a revised upload-banner RPC, the current/legacy hybrid Clinker Customer helper, and a bag-usage helper using the current cement dispatch source.
- Existing six-RPC draft remains separately documented and includes the Clinker Customer helper correction. The new draft repeats that helper so the dashboard repair proposal can be reviewed as one unit.
- No Android Java rendering change is required for the banner or Clinker Customer report: the existing app already calls the RPCs and consumes the existing response keys.
- Daily stoppage requires real shift/run data for the affected date; no client-side allocation patch has been made.

### Validation and release status

- Production checks were SELECT/catalog reads only. No Production table, function, policy, grant, schema, or data was changed.
- The new SQL is a draft only. It has not been parsed or executed in PostgreSQL, and no isolated PostgreSQL runtime test has been run.
- The helper upload schedule and live portal/APK remain untouched.
- Before any Production application: execute isolated fixtures, compare source totals and cancellations, test bag stock continuity/white-to-grey fallback, and recheck function owner/security/search_path/ACLs.
- For 20-Dec Daily Stoppage, verify/enter the missing shift record and running intervals using the existing authorized workflow; the report cannot infer a packer split from dispatch invoices alone.


### Client-side reporting clarification committed

The portal and Android source now make the missing-shift condition explicit without fabricating production:

- The Daily Stoppage Report keeps **allocated production** separate from **unallocated dispatch**.
- If the selected date has dispatch quantity but no Packing Plant shift/run record, the report displays that quantity as **UNALLOCATED DISPATCH**, with a clear warning that it cannot be assigned to packers until the real shift/run record is entered.
- The Android Daily Stoppage loader now also reads the existing performance RPC's `Total.on_date` value for that diagnostic. It does not use that amount as a packer production value.
- Existing JSON keys and report RPC signatures are unchanged.

Source commits:
- Portal UI diagnostic: `18d3b0ae9d1ab21405286854b93ea2d05067eeac`
- Android UI diagnostic: `2a2827ec05c203f6f1e49589edf22ffccd370533`
- Dashboard repair SQL draft and ACL-preserving refinement: `a36ee5dcc9695bf8e549a6a3e590aebd2e127d56`, `f791c8ebf03a39b9dac6927c0ec4273e24468c48`, `22be8c3d50dc08ddc15ace38cb4ccbecf99cb502`, `4098f148c61fea2eb99081facb0cba83cf7d9813`
- Read-only source regression SQL: `ed04ee81d6ea30a1437de23cba37d4217b359930`

Validation status:
- Static inspection confirms three function definitions in the new SQL draft, six matching `$function$` delimiters, no GRANT/REVOKE statements, and the bag helper's dispatch input now references `cement_dispatch_details` rather than `report_saved_lines`.
- Portal and Android source edits were checked for the new diagnostic text and data path. No local portal build or Android Gradle build has been run in this environment.
- GitHub Actions for the Android commit reported a Build Android APK workflow in progress at the time of this audit. This is not yet a passing build and does not mean an APK has been released or installed.
- No Production SQL, deployment, live portal, APK release, or Import Helper schedule change was performed.


### Follow-up CI verification — 20-Dec-2026 21:08 IST

- Android commit `2a2827ec05c203f6f1e49589edf22ffccd370533` was built by GitHub Actions run [50626929087](https://github.com/gmrgstsolutions-netizen/sales-dispatch-reports-android/actions/runs/50626929087).
- Run head SHA matches the Android source commit exactly; build, signing, workflow artifact upload, and draft-release publication all completed successfully.
- Workflow artifact: `Sales-Dispatch-Viewer-APK-349` (not expired at verification time).
- This is a successful branch build, not a Production APK release or installation. The generated build contains the stoppage diagnostic only; it does not by itself fix the server-side banner, clinker or bag RPCs.
- The repair SQL remains unexecuted because no isolated PostgreSQL runtime was available in this session. Production remains untouched.
