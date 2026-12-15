# Staging Readiness Audit — 15-Dec-2026

## Scope and safety

This audit covers only the feature branch and the separate Vercel/Supabase staging environment. Production Supabase project `arimgpcocnbuumwfxkmp`, the old portal, and production data were not changed. The portal's recurring 30-minute upload cycle must be protected during any future live-data acceptance test.

- Repository: `gmrgstsolutions-netizen/Commercial-reports-portal`
- Working branch: `feature/legacy-dispatch-weighbridge-rebuild`
- Staging Vercel project: `commercial-reports-andhra-cements-staging`
- Staging Supabase project: `tcyhmoazqycmvuuvkolh`

## Verified current status

| Area | Status | Evidence |
|---|---|---|
| GitHub feature-branch build | PASS | Commit `ad067e3d7baa7fc5852d5664154c55747b183055`; workflow run `49283415044` completed successfully. |
| CI diagnostics checks | PASS | Edge Function type-check, read-only inventory mapper test, and diagnostics response-contract validation completed successfully. |
| Portal build | PASS | CI step **Build portal** completed successfully. |
| Vercel staging preview | READY | Deployment `dpl_H2zZW8R3pbG2duNcgW944SHvaqbm`; preview URL below. |
| Staging database migrations | APPLIED | Latest recorded migration is `20261214121230` / `20261214150000_allow_active_uploaders_report_access`. |
| Recent Vercel warning/error logs | No matching entries | Last 30-minute preview query returned no warning/error/fatal records. This is not a substitute for browser testing. |
| Production isolation | PRESERVED | No production migration, data write, or production deployment was performed in this readiness pass. |

Preview: https://commercial-reports-andhra-cements-staging-c9h962x3n.vercel.app

Deployment inspector: https://vercel.com/gmrgstsolutions-5080/commercial-reports-andhra-cements-staging/H2zZW8R3pbG2duNcgW944SHvaqbm

## Staging database migration inventory

The staging project reports these latest migration entries:

- `20261214115213` — dispatch Packslip / Trade source storage
- `20261214115216` — atomic combined dispatch import
- `20261214115356` — dispatch invoice-key normalization
- `20261214115715` — latest Packslip Under Loading report
- `20261214121230` — active uploader report access

Earlier migration history includes the staging baseline, access hardening, login security, Cement source archive/import, Clinker cloud import, and Packing Bag receipt audit. Migration presence confirms application to staging, not end-to-end acceptance of every UI workflow.

## Existing synthetic validation evidence

Previous staging-only tests recorded in the implementation history include:

- Combined import transaction rollback when a later selected dataset fails.
- Duplicate Packslip file idempotency and immutable source archive behavior.
- Uploader date-window rejection for invalid Packslip dates.
- Invoice-key normalization across ordinary and non-breaking spaces.
- Under Loading inclusion/exclusion checks against completed Cement/Clinker invoices.
- Legacy Under Loading fallback when the new Packslip snapshot is empty.

These were synthetic database tests and must not be described as real workbook acceptance.

## Outstanding operational acceptance gates

1. **Authenticated uploader access:** reproduce the user's report-entry permission error using the actual `commercial@andhracements.in` browser session and capture the failing request/RPC. The account is confirmed active with role `uploader`; SQL-only checks have not reproduced the browser JWT context. Do not broaden database permissions without identifying the failing request.
2. **Real workbook acceptance:** test the user's actual Cement, Clinker, Packslip Details, and Trade/Non-Trade workbooks in staging. Confirm preview row counts, validation messages, one Save to Cloud action, saved counts, and report output. Do not invent or substitute source data.
3. **Combined upload acceptance:** test each supported selected-file combination, duplicate re-upload, partial source mismatch, and later-dataset failure. Confirm no partial cloud save.
4. **Dispatch report parity:** reconcile Product-wise, State/District, Invoice-wise, Transporter-wise, Trade/Non-Trade, and Under Loading reports against approved source workbooks and known historical outputs.
5. **Weighbridge acceptance:** test completed, pending second weighment, outside-main-gate/card-issue, raw-material, cement, clinker, and scrap classifications; verify replacement scope and Android viewer compatibility.
6. **Packing Plant acceptance:** test running-hour/TPH adjustment, interval reconciliation, shift-C rollover, 30-minute packer cleaning, no-overlap rules, daily reason entry, historical report preservation, and Excel exports.
7. **Packing Bag acceptance:** reconcile actual `PP Bags.xlsx` uploads, opening balance, receipts, dispatch-derived consumption, damages, daily ledger, and closing balance.
8. **Attendance and registers:** verify admin-only attendance upload, employee master mapping, shift/double-duty rules, and wage-period exports.
9. **Security and roles:** verify admin/uploader/viewer access in a real browser session, including direct RPC attempts and restricted actions. Keep role enforcement server-side.
10. **Release controls:** keep all acceptance on staging. No merge to production, production migration, production deployment, or old-portal switch until the user explicitly approves after reviewing test results.

## Known documentation/source follow-ups

- The README deployment paragraph previously said staging hosting was not configured; it is now updated to point to this audit and the actual preview.
- The master specification's working-branch label is aligned to the current feature branch.
- A successful CI/Vercel build proves compilation and deployment only. It does not establish that uploads, reports, exports, authentication, or business calculations are fully operational.

## Readiness decision

**Staging build: ready for controlled user acceptance. Production operations: not yet approved.**

The remaining gates require authenticated browser use and real source-workbook reconciliation. Do not label the new portal production-ready until those gates pass and the user accepts the result.
