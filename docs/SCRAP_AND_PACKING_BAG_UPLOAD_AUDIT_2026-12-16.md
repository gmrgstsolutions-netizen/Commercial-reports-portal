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
