# Weighbridge direct-Cement candidate allocation check

**Date:** 22-Dec-2026  
**Environment:** Production read-only transaction; explicitly rolled back.  
**Scope:** Weighbridge report dates 19–23-Dec-2026.  
**Status:** Diagnostic simulation only. Not a replacement for the complete RPC allocation regression.

## Results

The current Production `get_weighbridge_transaction_report('2026-12-19','2026-12-23')` returned **18 NO MATCH passes** in this run.

A bounded direct-Cement candidate query examined 164 eligible Cement invoice rows in the dispatch-date cohort. Candidates were excluded when cancelled or already represented in `report_saved_lines` by normalized invoice reference. The query required:
- same normalized vehicle;
- same Cement/Clinker product group (direct Cement rows therefore match Cement passes only);
- dispatch date within ±1 day of the Weighbridge second date;
- positive invoice quantity below the pass quantity divided by 0.99;
- absolute quantity difference below 1%.

For each unmatched pass, candidates were ranked by date distance, dispatch date, and invoice number. For each invoice, passes were ranked by date distance, pass date, and pass number. This produced:
- **18** possible pass/invoice pairs in the filtered candidate set;
- **8** pairs within 1% that were the mutual nearest candidate for both that pass and that invoice;
- 8 one-to-one candidate pairs, including 4 on 22-Dec.

### Mutual-nearest candidates (not confirmed matches)

| Weighbridge date | Pass | Invoice | WB quantity | Invoice quantity | Difference vs invoice |
|---|---:|---|---:|---:|---:|
| 19-Dec | 601516 | ACDP26041863 | 35.56 | 35.50 | 0.1690% |
| 19-Dec | 601531 | DCDP2603434 | 25.58 | 25.50 | 0.3137% |
| 21-Dec | 602080 | ACDP26042541 | 34.24 | 34.24 | 0.0000% |
| 21-Dec | 602099 | ACDP26042570 | 40.64 | 40.64 | 0.0000% |
| 22-Dec | 602085 | ACDP26042568 | 36.08 | 36.00 | 0.2222% |
| 22-Dec | 602093 | ACDP26042563 | 36.10 | 36.00 | 0.2778% |
| 22-Dec | 602096 | DCDP2603479 | 36.12 | 36.00 | 0.3333% |
| 22-Dec | 602147 | ACDP26042622 | 34.56 | 34.56 | 0.0000% |

## Important limitations

This is a **candidate-level allocation diagnostic**, not a full reproduction of the Production RPC:
- It starts from the RPC's current `NO MATCH` passes, but its direct-Cement query does not combine candidates with the existing saved-line and Clinker invoice pool in one shared allocation run.
- It uses mutual-nearest one-to-one ranking as a conservative collision screen. It does not execute the RPC's exact phase 1–4 ordering, recursive combinations of up to five invoices, or the existing used-invoice state across all passes.
- It does not establish that the import/source semantics are valid for every historical period.
- A mutual-nearest pair is not sufficient evidence to alter a Production report. All eight remain review candidates.

## Next required regression before implementation

Build a test-only full allocation harness from the exact current RPC source, adding direct Cement candidates with invoice number as the stable identity. Run it in a rolled-back Production transaction and compare the complete output against the current RPC for 20–22-Dec. Verify saved-line and Clinker matches remain unchanged, one invoice is never assigned twice, duplicate line keys do not collapse invoice identities, cancellations remain excluded, the five-invoice cap and tie-breaks remain identical, and phase-4 truck-only rows remain review-only.

**Approval boundary:** No Production RPC, schema, grants, RLS, business rows, portal, APK, scheduled task, or traffic routing was changed. A separate explicit approval is required before any Production RPC modification/application.
