# Scrap Sales and Packing Bag Upload Audit — 16 Dec 2026

Scope: feature branch `feature/legacy-dispatch-weighbridge-rebuild` and Supabase staging project `tcyhmoazqycmvuuvkolh` only. Read-only audit; no operational data changed.

## Scrap Sales

### Current implementation
- Frontend: `starter/andhra-cements-portal/src/ScrapSalesUpload.jsx`.
- The page is administrator-only and explicitly preview/export-only. It does not call the database.
- It detects `InvNo`, `InvoiceDate`, `ItemCode`, and `Quantity`; retains source columns in a validation workbook; flags repeated invoice/item candidates; and preserves original quantity precision.
- Database RPC `public.save_scrap_sales(jsonb)` exists, but it is not wired to the UI.
- The RPC requires an active admin through `private.is_admin()`, accepts 1–500 rows, checks required invoice/date/item/quantity fields, and upserts by `line_key`.

### Staging facts
- `private.scrap_sales`: 371 rows, date range 25-May-2023 through 18-Nov-2026.
- No blank invoice numbers and no future-dated rows.
- One existing zero-quantity line: invoice `DPMISC2500001`, item `SERVICECHARGES`, dated 26-Sep-2025. This is retained as historical source data; do not delete or rewrite it without business confirmation.

### Remaining blockers before enabling cloud save
1. Add explicit frontend save flow and success/refresh handling, or keep preview-only and label it clearly. Current behavior is preview/export only.
2. Harden RPC batch validation against duplicate `line_key` values inside one request; otherwise an ON CONFLICT upsert can fail when the same target key appears twice in a single INSERT.
3. Validate non-finite / out-of-range numeric inputs and define whether zero quantity is valid for service-charge lines. Existing historical zero quantity means a blanket positive-quantity rule would be unsafe.
4. Confirm whether the stable identity is invoice + item code only, or whether multiple legitimate same-item lines per invoice need an additional source line identifier. Do not collapse lines without that decision.
5. Validate source aliases against the actual Scrap workbook and reconcile invoice-level totals so `Totalvalue` is not double-counted across item lines.

No Scrap RPC or historical Scrap rows were changed during this audit.

## Packing Bag Consumption & Damages

### Current implementation
- Frontend: `starter/andhra-cements-portal/src/PackingBagUsageUpload.jsx`.
- Admin-only upload calls `public.save_packing_bag_usage_upload(jsonb)`.
- UI validates date range (01-Apr-2026 through local today), bag-type mapping, non-negative consumption/damages, and duplicate bag-type/date rows before submission.
- Database rechecks admin role, date range, non-negative values, active bag types, duplicate bag-type/date keys, and applies an upsert by bag type/date.
- Historical consumption through 18-Nov-2026 is authoritative from uploads; after that, missing dates are dispatch-derived, with an uploaded row taking precedence.

### Staging facts
- `public.packing_bag_usage_uploads`: 1,160 rows, 01-Apr-2026 through 18-Nov-2026; no negative values or missing bag-type IDs.
- Five bag types each have complete daily coverage for all 232 dates (01-Apr through 18-Nov):
  - OPC Yellow
  - OPC White
  - PPC Yellow
  - PPC White
  - PPC Laminated Yellow
- Three active bag types have no usage-upload rows in that period:
  - OPC Grey
  - PPC Grey
  - PPC Super Laminated
- This does not establish that those types were consumed; their opening/usage treatment should be checked against the authoritative `PP Bags.xlsx` and master-data configuration before changing anything.
- The existing warning in the UI asks for every active bag type on every historical date. The current staging data demonstrates that this condition is not met for those three types, even though the five other types have full coverage.

### Remaining checks
1. Reconcile all eight bag types and their active status, opening balances, and expected historical usage against `PP Bags.xlsx`.
2. Confirm whether zero rows are required for the three types with no historical usage, or whether they should be inactive for that historical period. Do not synthesize rows.
3. Acceptance-test the report at 18-Nov-2026 (authoritative upload boundary), 19-Nov-2026 (dispatch-derived boundary), and a date with an explicit manual override.
4. Confirm stock statement and ledger balances reconcile to opening stock + receipts − consumption − damages, retaining whole-NOS damage rounding rules.

No bag usage, opening balance, receipt, baseline, or stock ledger data was changed during this audit.

## Readiness conclusion
- Scrap Sales is not yet an operational cloud uploader; it remains a validated preview/export page.
- Packing Bag Usage has a connected atomic database save path, but historical master-data reconciliation for three bag types and the three-date stock-ledger acceptance test remain open.
- This audit is staging-only. Production database, legacy portal, scheduled uploads, and APK were not touched.

## Follow-up hardening — 16 Dec 2026

- Staging migration `20261216210000_harden_scrap_sales_batch_duplicate_keys.sql` now rejects blank line keys, negative quantities, and duplicate line keys within one request before the upsert. Authenticated execute remains granted; the RPC still requires an active administrator. Historical Scrap row count remains 371.
- Scrap workbook date parsing now validates calendar dates for both ISO and day/month/year inputs. Impossible dates such as 31/02/2026 are rejected in preview rather than reaching the database cast.
- Feature-branch build check run #593 completed successfully for the earlier backend migration. The frontend date-parser update is a subsequent commit and its build is being checked separately.
- Updated bag master reconciliation: OPC Grey and PPC Grey have opening quantity zero and recorded receipts through 18-Nov-2026 but no usage-upload rows in that period. PPC Super Laminated has no usage-upload rows through 18-Nov-2026; its later stock statement includes receipts and dispatch-derived usage. These are unresolved historical source gaps, not proof of zero actual consumption.
- No bag history was synthesized, no opening balances were changed, and no Scrap operational rows were imported.

- The Scrap calendar-date parser update passed feature-branch build check run #594.
- A manual Vercel staging deployment of that code commit was attempted but the Vercel API rejected it because the team's free API deployment quota (>100 deployments/day) is exhausted for 24 hours. No deployment settings or billing were changed. The last confirmed READY deployment still points to commit `0b3dd5582a6225f97f269bd3a0823594d26182a8`, so the new Scrap date-parser change is committed and CI-verified but not yet included in the deployed staging URL.

- Packing-bag stock statement acceptance query covered 23 consecutive dates (18-Nov through 10-Dec-2026), 184 bag/day rows. Verified zero negative closing balances, zero daily formula mismatches, and zero opening-to-prior-closing continuity mismatches.
- Daily ledger source labels across that range: 5 actual-upload bag/day rows on 18-Nov, 3 rows marked “No actual upload (production excluded)” on 18-Nov, and 176 dispatch-derived rows from 19-Nov through 10-Dec. This confirms the intended historical cutoff and derived period separation; it does not resolve the three missing historical source records.


## Latest staging ledger recheck — 16-Dec-2026

- Queried `public.get_packing_bag_ledger` using the active staging uploader identity in a read-only transaction; transaction was rolled back after the query.
- Coverage: 18-Nov through 16-Dec-2026 inclusive, 29 consecutive days, all 8 active bag types (232 bag/day rows).
- Verified 0 negative closing balances, 0 daily formula mismatches, and 0 opening-to-prior-closing continuity mismatches.
- This extends the previously audited 18-Nov–10-Dec range through 16-Dec. It does not resolve the historical missing usage-upload records for OPC Grey, PPC Grey, and PPC Super Laminated; a complete authoritative workbook covering those types and the later dates is still required before backfilling.
- No stock rows, receipts, opening balances, or usage records were changed by this verification.


## Library workbook reconciliation — 16-Dec-2026

- Located two prior Library workbooks: `PP Bags.xlsx` and `PP Bags(1).xlsx`.
- `PP Bags(1).xlsx` contains 1,005 nonblank records for five bag types, 01-Apr through 18-Oct-2026. Its date/type/consumption/damages rows produce the same MD5 as the matching 1,005 staging rows; the row-level ordered hash matches exactly.
- `PP Bags.xlsx` contains only 201 OPC Yellow records for 01-Apr through 18-Oct-2026; it is an older/narrower copy.
- Neither workbook includes OPC Grey, PPC Grey, or PPC Super Laminated. Neither contains records after 18-Oct-2026. The staging upload ledger already has 232 days through 18-Nov for the five populated types.
- These files therefore validate the five populated bag types through 18-Oct but do not authorize any backfill for the three missing types or 19-Oct–18-Nov. No staging rows were changed.
