# Production Packing Bag Stock Reconciliation — 15-Dec-2026

## Scope and source completeness

Compared the user's production statement dated 15-Dec-2026 with the staging bag ledger. The staging dispatch source has no report upload after 12-Dec-2026: `report_uploads` contains 10, 11 and 12-Dec records only, and the latest `private.report_saved_lines` invoice date is 12-Dec. Therefore 13–15 Dec are not available for dispatch-derived bag consumption in staging.

## MTD reconciliation

| Item code | Production MTD consumption | Staging MTD through 15-Dec | Difference | Production MTD damages | Staging MTD damages | Production MTD receipts | Staging MTD receipts |
|---|---:|---:|---:|---:|---:|---:|---:|
| BG-PP-OPC53-Y | 125,520 | 87,490 | 38,030 | 50 | 35 | 0 | 0 |
| BG-PP-NT-53 | 104,500 | 89,750 | 14,750 | 41 | 36 | 0 | 0 |
| BG-PP-PPC-Y | 289,400 | 216,670 | 72,730 | 115 | 86 | 278,000 | 148,000 |
| BG-PP-NT-PPC | 7,480 | 6,280 | 1,200 | 0 | 0 | 0 | 0 |
| BG-LM-PPC | 11,660 | 11,660 | 0 | 13 | 13 | 0 | 0 |
| BG-RPP-NT-OPC53 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| BG-RPP-NT-PPC | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| BG-LM-PPC-SUPER | 14,150 | 7,530 | 6,620 | 14 | 7 | 0 | 0 |

- Total consumption shortfall against production: 133,330 NOS; damages shortfall: 56 NOS.
- PPC Yellow receipts are short by 130,000 NOS (production MTD 278,000; staging 148,000).
- OPC Grey receipts are short by 160,000 NOS for the financial year (production YTD 560,000; staging 400,000). This is a separate receipt-history gap, not a dispatch-consumption difference.
- For OPC Yellow, OPC White, PPC Yellow, PPC White and PPC Super Laminated, production-vs-staging consumption and damage differences correspond to the missing 13–15 Dec period. PPC Laminated Yellow and PPC Grey reconcile on the values available.
- PPC Super Laminated historical usage before the dispatch-derived period remains separately unverified because the prior PP Bags workbook had no historical upload rows for this type.

## Closing balance reconciliation

Production closing balances reconcile to staging's 12-Dec closing balances after applying missing transactions. Examples:
- OPC Yellow: 339,615 staging close less 38,030 consumption and 15 damages = 301,570 production close.
- PPC Yellow: 389,037 staging close plus 130,000 missing receipts less 72,730 consumption and 29 damages = 446,278 production close.
- OPC White: 2,590 staging close less 14,750 consumption and 5 damages = -12,165 production close.
- PPC Super Laminated: 43,494 staging close less 6,620 consumption and 7 damages = 36,867 production close.

This supports missing source transactions as the cause of the variance, not a changed 20 bags/MT or damage-rate formula. It does not replace the need to load and verify the missing source records.

## Source completeness safeguard

- The previous ledger labelled every post-18-Nov day without a usage upload as `Dispatch-derived`, even if no dispatch report for that date had been uploaded. That could make a missing day look like a valid zero-consumption day.
- Staging migration `20261216235000_mark_missing_dispatch_uploads_in_bag_ledger.sql` now labels a date `Dispatch-derived` only when a matching `report_uploads.report_date` exists. Otherwise it returns `Awaiting dispatch upload`; explicit bag usage uploads remain `Actual upload`.
- Read-only uploader-context verification: 10–12 Dec show `Dispatch-derived`; 13–15 Dec show `Awaiting dispatch upload` for all 8 bag types.
- No opening balances, receipts, usage rows, or production data were changed. The production statement was used for comparison only; production database and old portal were not accessed or modified.
