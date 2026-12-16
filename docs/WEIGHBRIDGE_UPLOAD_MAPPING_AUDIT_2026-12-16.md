# Weighbridge upload mapping audit — 16 December 2026

Scope: feature branch `feature/legacy-dispatch-weighbridge-rebuild` and Supabase staging project only. No production data or old portal was changed.

## Frontend mapping verified

Source: `starter/andhra-cements-portal/src/WeighbridgeUpload.jsx`.

### Pending / Under Loading

- UI selects the `pending` workbook type and calls `replace_weighbridge_snapshot` with `p_kind: "under_loading"`.
- Workbook parser identifies the header by Pass No, Fst Wgt and Inv NO.
- Maps Pass No, Vehicle No, DC Date, DC Qty, Material, supplier/transporter, first weight/date/time, invoice details and related source fields.
- Second weighment fields are not required; if any second weighment value is populated, the row is rejected as belonging in Completed.
- Duplicate Pass No values inside the workbook are skipped in the preview.
- The UI blocks invalid rows and snapshots above 1,000 rows. It warns that this is a full snapshot replacement and must not be split into multiple uploads.

### Card Issue / Outside Main Gate

- UI calls `replace_weighbridge_snapshot` with `p_kind: "outside_gate"`.
- Maps RF CODE, Vehicle No, date, material, supplier/transporter and invoice weight.
- Duplicate RF CODE values inside the workbook are skipped.
- Database contract removes vehicles already represented in Pending.

### Completed weighments

- There is no completed-weighment workbook uploader in the current UI.
- The main portal explicitly labels completed weighments read-only pending historical Pass No reconciliation.
- Backend save RPC is `save_weighbridge_completed(jsonb,text)`; a staging migration now rejects duplicate normalized `line_key` values within one batch before upsert.

## Staging data observations

- Completed table: 84,688 rows; date range 2026-01-01 through 2026-12-12.
- No blank Pass No values and no blank/duplicate normalized line keys.
- Pass No repeats across dates are common (35,446 groups); therefore a global Pass No uniqueness rule would be unsafe without confirming the pass-number reset convention.
- 170 Pass No groups repeat on the same DC date: 149 groups have the same vehicle on both rows, while 21 groups have different vehicles. No group has more than two rows. These require source-workbook reconciliation before enabling completed uploads; the 21 different-vehicle groups are the highest-priority exceptions.
- Current snapshot tables: 2 Pending rows and 8 Outside Gate rows, all dated 2026-12-12.

## Result / next steps

- Pending and Outside Gate frontend-to-RPC names and core field mapping are aligned.
- Do not enable completed upload or impose global Pass No uniqueness until the 170 same-date duplicate groups are reconciled against original weighbridge workbooks.
- Browser upload acceptance tests still require a valid authorized uploader/admin session.
- Portal is not approved for operations yet.

## Follow-up report and import validation — 16 Dec 2026

- Staging transaction report for 12-Dec-2026 returned 37 completed transactions: 13 exact matches, 23 within the configured 1% quantity tolerance, 1 unmatched, and 0 duplicate rows excluded.
- The unmatched row is Pass No. 600290 / vehicle AP16TJ0659 / material OPC53H / net 31.96 MT. The function reason is no dispatch record for this vehicle within the allowed +/-1 day window. It remains explicitly unmatched.
- Completed weighment report date uses DC date; transaction reconciliation range uses second-weighment date. For 12-Dec-2026, staging had 1 cement/clinker row with DC date 12-Dec and 37 with second date 12-Dec. These are different report-date semantics and should remain clearly labelled in the UI.
- Introduced shared strict Excel date parser `src/dispatch/isoDate.js`; both Weighbridge and Scrap workbook previews now reject impossible calendar dates rather than accepting date rollover. Added node tests for ISO, DMY, timestamps, Excel serials, leap years, and invalid dates. Feature-branch workflow now runs this test file.
- The latest feature branch commit is `e21b0208cfbc38d4b34d9b4db3c71de03a9d23cc`; GitHub Actions run #603 was in progress at the time of this note. No staging operational rows or production data were changed by these checks.

- Shared parser follow-up: `src/dispatch/isoDate.js` is now used by both Scrap and Weighbridge workbook upload previews. Added `isoDate.test.js` for valid ISO/DMY dates, timestamp dates, Excel serials, Date objects, leap-year rules, and impossible calendar dates. CI workflow includes this test.
- GitHub Actions feature-branch build check #603 completed successfully, including the new date parser tests and production Vite build.
- Vercel staging deployment remains quota-blocked for new deployments; this code is committed and CI-verified but not yet deployed to the current staging URL.
