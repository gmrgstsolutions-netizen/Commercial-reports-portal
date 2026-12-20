# Production dashboard sync follow-up — 20 December 2026

## Scope and safety

This is a read-only follow-up against Production Supabase project `arimgpcocnbuumwfxkmp`. All checks were SELECT/catalog reads or SELECT calls to existing report functions under an authenticated-context test. No Production data, schema, functions, grants, RLS, portal deployment, APK installation, or Import Helper schedule was changed.

The Production 30-minute Import Helper remains undisturbed. Staging remains paused.

## 1. Clinker Customer report — confirmed stale legacy quantity base

The live `private.clinker_customer_report_data(date)` definition still builds its `lines` CTE from `private.report_saved_lines`. It only uses `private.clinker_dispatch_invoices` for customer enrichment, not as the current quantity base.

Authenticated-context call for 20-Dec-2026 returned:
- Live Clinker Customer report on-date: **1,253.60 MT**.
- Current dedicated clinker source on-date at the follow-up query: **2,034.88 MT**.
- Exact hybrid-source SELECT test (dedicated current rows plus legacy-only rows unmatched by dispatch date + quantity + normalized vehicle): **2,034.88 MT** on-date.
- No unmatched legacy quantity was added for 20-Dec in that hybrid test.

The current-source quantity is changing with the normal imports, so repeat the comparison immediately before any future application. The hybrid helper draft already exists in `docs/sql-drafts/20261220_production_dashboard_sync_repairs_DRAFT_NOT_FOR_EXECUTION.sql`. It is still a draft and has not been applied to Production.

## 2. Packing-bag consumption — confirmed legacy cut-off

The live `private.packing_bag_usage_daily(date,date)` definition still derives `dispatch_daily` from `private.report_saved_lines`. Its authenticated-context output for 19-Nov through 20-Dec currently ends on **15-Dec**.

The latest eligible current-source bag dispatch is **18-Dec**. Read-only reconciliation by active bag type confirms the current dedicated cement source contains eligible bag dispatch on 18-Dec, including:
- OPC White: 280.50 MT
- OPC Yellow: 157.00 MT
- PPC White: 72.00 MT
- PPC Yellow: 312.50 MT
- PPC Laminated Super: 7.50 MT

The source also shows no eligible bagged dispatch on 19-Dec or 20-Dec, so the latest current-source date is 18-Dec rather than the current date.

The usage upload table's latest uploaded business date is 18-Nov-2026. The proposed helper therefore keeps uploaded historical usage through 18-Nov and uses `private.cement_dispatch_details` from 19-Nov onward.

The draft retains product/sales-channel mapping, cancelled-invoice exclusion, 20 bags/MT, damages rates, receipt inputs, stock roll-forward, and OPC White-to-Grey fallback. The audited 18-Nov baselines include OPC White closing 164,224 NOS and OPC Grey closing 343,000 NOS; subsequent Grey receipts are also present. The proposed recursion must still be executed against an isolated PostgreSQL database and reconciled through white-stock exhaustion before any Production approval.

## 3. Daily stoppage production — missing operational shift/run records

The live `public.get_packing_plant_stoppage_report(date,date)` reads current `private.cement_dispatch_details` for dispatch quantity, then allocates by the actual Packing Plant shift and running-interval records.

Read-only check for 17-Dec through 20-Dec:
- 17-Dec: D shift exists; 16 running intervals.
- 18-Dec: D shift exists; 12 running intervals.
- 19-Dec: D shift exists; 14 running intervals.
- 20-Dec: no `public.pp_shifts` row and therefore no shift-linked running intervals.

The report function returned rows only for 17–19-Dec in the selected range. It returned no per-packer report rows for 20-Dec. This is not a stale cement-dispatch source issue; there is no valid shift/run basis for allocating 20-Dec dispatch to P1/P2/P3/Bulk. The portal/Android source diagnostic separates unallocated dispatch from allocated production. The actual shift/run record must be entered or verified through the authorized Packing Plant workflow. Do not fabricate an allocation.

## 4. Current-source snapshot and regression notes

Follow-up query time: 20-Dec-2026 16:29 UTC (21:59 IST).

- Cement current-source bag dispatch has 4,719 rows dated 19-Nov through 20-Dec; eligible mapped bag dispatch was present through 18-Dec.
- Clinker dedicated source has 8,662 FY rows at the time of the count; on-date source quantities can change with subsequent helper imports.
- The live Clinker Customer report remains legacy-based.
- The live bag usage helper remains legacy-based.
- The live stoppage function already uses the dedicated cement source but requires real shift/run rows for per-packer allocation.

A first combined diagnostic query referenced a nonexistent `pp_shifts.shift_date` column and failed without changing data. Schema inspection confirmed the correct column is `business_date`; the corrected read-only queries then succeeded.

## 5. Source-controlled proposal and remaining gates

The combined draft is:
`docs/sql-drafts/20261220_production_dashboard_sync_repairs_DRAFT_NOT_FOR_EXECUTION.sql`

It contains:
- Clinker customer hybrid source logic.
- Packing-bag current cement source logic with stock recursion and OPC White-to-Grey fallback.
- Earlier banner timestamp proposal (the banner timestamp RPC was separately approved/applied and must not be re-applied from this combined draft).

The banner portion is already applied separately under its own approved migration. Treat the combined SQL as a review draft only; do not execute it as a whole. Any future application must isolate only the specific reviewed function(s), preserve owner/security/search_path/ACLs, and receive separate explicit approval.

Required before Production application of the remaining Clinker and bag helper fixes:
1. Execute in isolated PostgreSQL with matching schema and fixtures.
2. Verify Clinker hybrid totals and customer grouping against invoice/date/quantity/vehicle identities and cancellation exclusions.
3. Verify bag stock roll-forward day by day, including 18-Nov baseline, receipts, OPC White exhaustion, Grey fallback, damages, cancellation exclusions, and non-negative closing stock.
4. Recheck function owner, volatility, security mode, search_path, and exact EXECUTE ACLs.
5. Repeat live-source reconciliation immediately before application.

No Production change is authorized by this audit.
