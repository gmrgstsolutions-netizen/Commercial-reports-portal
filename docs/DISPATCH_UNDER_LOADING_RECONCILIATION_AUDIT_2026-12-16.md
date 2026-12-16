# Dispatch and Under Loading reconciliation audit — 16 December 2026

## Scope and safety
- Repository: `gmrgstsolutions-netizen/Commercial-reports-portal`
- Branch: `feature/legacy-dispatch-weighbridge-rebuild`
- Database checked: Supabase staging project `tcyhmoazqycmvuuvkolh` only.
- No production database, old portal, or live operational rows were modified by this audit.
- The SQL change below updates a report function only; it does not rewrite saved allocation or dispatch data.

## Combined Dispatch uploader
Frontend component: `starter/andhra-cements-portal/src/CombinedDispatchUpload.jsx`

Supported datasets:
- Cement dispatch
- Clinker dispatch
- Under Loading / Packslip Details
- Trade / Non-Trade supplementary source

The UI submits selected datasets through one `save_combined_dispatch_import` RPC call. The database function validates all selected datasets before writers run and returns an atomic success result. It checks row limits (1–10,000), duplicate invoice or packslip keys, required reporting dates, uploader date window, exact-file SHA-256 duplicate detection, and one-to-one Cement / Trade invoice matching when both workbooks are selected.

Cement remains authoritative. Trade / Non-Trade only fills blank mapped operational fields; Cement date, product, quantity, and nonblank fields are not overwritten. The original source payload is archived for both sources; supplementary source quantity is not added to Cement dispatch.

## Packslip header compatibility correction
The supplied Packslip Details format uses `State` and `District`, while the uploader originally required `StateName` and `Districtname`. The frontend now accepts either short or expanded heading for both fields and maps them into the same state and district fields.

Frontend commit: `75382415891ac0a2e7d47d97fb29dbdfe70f8497`.
GitHub Actions run 49724309977 completed successfully. Vercel staging deployment for this commit reached READY:
https://commercial-reports-andhra-cements-staging-8ex5bhj0g.vercel.app

## Under Loading snapshot and fallback findings
Staging counts at audit time:
- New Packslip source files: 0
- New Packslip archived source rows: 0
- New Packslip current snapshot rows: 0
- Legacy `report_saved_lines` rows with kind `allocated`: 371
- Latest legacy allocation report date: 2026-12-12
- Latest legacy file rows: 15

Therefore, `get_under_loading_report(date)` still uses the backward-compatible legacy allocation fallback until a Packslip Details workbook is uploaded through the new combined uploader. The new source archive/current snapshot tables remain empty; no sample or synthetic Packslip data was inserted.

## Legacy Packslip reconciliation correction
The legacy `report_saved_lines.source_ref` field contains Packslip numbers (all 371 allocated rows had a nonblank value), not invoice numbers. The previous fallback cancellation predicate compared that Packslip reference directly to cancelled invoice numbers and was therefore not a reliable invoice cancellation check.

Read-only staging reconciliation found:
- 71 of 371 legacy allocated rows have Packslip numbers already present in Cement dispatch.
- 0 legacy rows directly matched cancelled invoice numbers (as expected for a Packslip-vs-invoice comparison).
- 0 linked cancelled Cement Packslips were found in the current legacy allocation set.
- 0 linked completed Clinker Packslips were found in that set.
- The latest legacy snapshot (15 rows) currently has 0 overlaps with completed Cement Packslips.

A guarded migration was added and applied to staging only:
`supabase/migrations/20261216190000_reconcile_legacy_under_loading_packslips.sql`

It updates only the report function definition. The legacy fallback now:
- Excludes Packslips already present in completed Cement dispatch.
- Excludes Packslips present in Clinker source rows.
- Maps cancelled Cement invoice numbers to their Cement Packslip numbers before exclusion.
- Maps cancelled Clinker invoice numbers to their source Packslip numbers before exclusion.

Post-migration verification confirmed all three key predicates are present in the staging function definition. The latest legacy snapshot remains 15 rows because none of those 15 currently overlap with invoiced Cement Packslips. Historical saved allocation rows were not deleted or rewritten.

Migration commit: `55a0764cd89b40ee568750bccbd050761bb12be4`.
Vercel staging deployment for that commit reached READY:
https://commercial-reports-andhra-cements-staging-c0fvm6oca.vercel.app

## Remaining validation blockers
- No new Packslip Details workbook has yet been uploaded to staging, so real source workbook acceptance and atomic cloud save remain untested.
- Actual user browser login, first-password-change, PIN enrollment, and uploader session still need verification.
- The designated viewer account is not present in staging Auth or profiles; do not create it without explicit authorization.
- Completed weighment upload remains read-only pending historical Pass No reconciliation.

## Operational readiness status
Not cleared for operations. Continue staging-only validation; keep production and the old portal untouched.
