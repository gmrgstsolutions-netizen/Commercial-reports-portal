# V1 Dispatch Historical Workbook Validation Gate

**Status:** blocked pending original invoice workbooks  
**Reviewed:** 10 December 2026  
**Branch:** `feature/legacy-dispatch-weighbridge-rebuild`

This checklist is a source-data validation gate for the proposed V1 dispatch storage model. It is not an import instruction and does not authorize any database change.

## 1. Library search result

The available Library was searched for source workbooks using the expected Cement, Clinker, Scrap and cancellation field names and invoice terminology.

Located:
- `Sales Details.xlsx`: a 1–19 September 2026 packslip-detail workbook. It contains packslip/order/truck/customer/item/quantity/carrier/status fields, not the authoritative invoice-level Cement, Clinker or Scrap source workbooks.
- `Andhra_Cements_Packer_Stoppage_Reasons_Upload_Template.xlsx`: unrelated Packing Plant historical stoppage template.

Not located:
- Cement Dispatch invoice workbook.
- Trade/Non-Trade invoice enrichment workbook.
- Clinker Dispatch invoice workbook.
- Scrap Sales invoice workbook.
- ReversedInvoice cancellation workbook(s).

Therefore, no source-workbook uniqueness, repeated-line, column-completeness, or invoice-level financial validation has been performed. Live database row counts and schema observations do not replace this source-file check.

## 2. Required workbook checks

### Cement Dispatch (authoritative)
- Confirm exact headers and all additional columns in every historical workbook.
- Confirm one invoice per source row and test normalized `InvNo` uniqueness across the complete period.
- Confirm blank customer fields (including GODOWN) remain valid and are not dropped.
- Confirm `Qty` is the authoritative MT value and decimal precision is retained.
- Confirm dispatch date is the report date.
- Verify the product code mapping: OPC53B, PPCB, OPC53H, PPCH, PPCL.
- Compare source invoice count and MT totals by month/product with independently supplied workbook totals.

### Trade / Non-Trade enrichment
- Match Cement `InvNo` to supplementary `Invno` by normalized invoice number alone.
- Preserve every populated Cement value.
- Fill only blank Cement fields from the supplementary file.
- Retain all supplementary-only columns on the consolidated row.
- Never add or substitute supplementary `Qty`.
- Report every unmatched/duplicate invoice pair for resolution; do not silently discard.

### Clinker Dispatch
- Confirm exact headers and complete source coverage.
- Test normalized `InvoiceNo` uniqueness; do not use historical `source_key` as a unique key.
- Confirm `InvoiceDate` is the report date and `Shippeddate` remains a separate source field.
- Keep Clinker independent from Cement even when invoice numbers overlap.
- Retain all 22 source columns and compare count/MT totals by month and item.

### Scrap Sales
- Confirm exact headers, including source spelling `Warehosue`.
- Examine every repeated normalized `InvNo` + `ItemCode` pair in the actual workbook.
- The live-table review found 8 repeated candidate pairs. Classify each as:
  - repeated upload of the same source line (dedupe candidate), or
  - legitimate separate line (requires a stable source-line discriminator).
- Do not enforce the candidate composite unique index until all repeats are classified.
- Confirm whether `Totalvalue` is invoice-level; count it once per invoice, not once per item row.
- Preserve quantity exactly as supplied. Do not combine quantities across different material codes or assume UOM.
- Compare invoice counts, line counts and financial totals by month.

### Cancellation files
- Confirm the exact source columns and date parsing.
- Normalize invoice number consistently; cancellation matches invoice number alone.
- A Cement/Clinker cancellation must independently exclude every matching invoice in both datasets.
- Scrap cancellation excludes all item lines for the matching Scrap invoice.
- Preserve unmatched cancellation entries for the cancellation register.
- Confirm duplicate cancellation rows are handled idempotently and retain their import audit.

## 3. Import acceptance evidence

Before any historical import is proposed, produce a reconciliation workbook/report containing:
- source file name, SHA-256, sheet name and source row count;
- parsed date range and exact source headers;
- blank invoice/item keys and malformed dates/numbers;
- duplicate normalized keys with source row numbers and full row comparison;
- counts and MT/value totals by month, dataset and product/item;
- Cement-to-Trade/Non-Trade match coverage and conflict list;
- cancellation match/unmatched counts by dataset;
- a row-level explanation for every skipped, updated or rejected record.

No batch may be published until the entire workbook set passes validation. Staging and publication must be separate operations, with rollback/reconciliation designed before implementation.

## 4. Decision register

| Decision | Current state | Gate |
|---|---|---|
| Cement key = normalized invoice number | Candidate supported by live-table audit | Confirm complete source workbook uniqueness |
| Clinker key = normalized invoice number | Candidate supported by live-table audit | Confirm complete source workbook uniqueness |
| Scrap key = invoice + item code | Not finalized; 8 duplicate pairs observed | Inspect original rows; add source-line key if legitimate repeats |
| Cement + Trade/Non-Trade | Cement authoritative; supplements fill blanks only | Validate all source invoice matches |
| Clinker report date | InvoiceDate | Confirm date parsing from workbook |
| Scrap invoice total | Count once per invoice | Confirm source semantics |
| Cancellation key | Invoice number alone | Validate source cancellation coverage |
| Scrap UOM | Unmapped | Wait for user item-by-item mapping |

## 5. Safety boundary

- Do not change the legacy portal, APK, production Supabase schema, or existing production data.
- Do not run the guarded SQL review draft in `docs/sql-drafts/`.
- Do not add this draft to `supabase/migrations/` until the source validation, schema/security review, and explicit approval are complete.
- Do not infer missing source rows or reconstruct original workbook contents from aggregate database counts.
