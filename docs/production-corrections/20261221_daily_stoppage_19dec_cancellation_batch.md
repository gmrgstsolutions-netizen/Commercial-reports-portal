# Production data correction — Daily Stoppage Report, 19 December 2026

**Date:** 2026-12-21  
**Production project:** `arimgpcocnbuumwfxkmp`  
**Scope:** One erroneous cancellation-upload batch only.

## Approved business reference

The ERP control report supplied by Commercial for 2026-12-19 totals **4,591.92 MT**:
- OPC53B: 2,057.54 MT
- OPC53H: 901.00 MT (576.50 NonTrade + 324.50 Trade)
- PPCB: 317.88 MT
- PPCH: 1,219.00 MT (119.00 NonTrade + 1,100.00 Trade)
- PPCL: 31.00 MT
- PPCSUPERL: 65.50 MT

The source dispatch rows in Production matched the ERP total exactly: 210 rows / 4,591.92 MT.

## Root cause and correction

A cancellation import batch marked all 210 valid dispatch invoices for 2026-12-19 as cancelled. The exact batch was identified by:
- `invoice_date = 2026-12-19`
- `uploaded_at = 2026-12-20 18:02:21.40322+00` (UTC; 23:32:21.40322 IST)
- 210 rows, all matching the 210 dispatch rows.

Commercial explicitly approved deletion of these 210 cancellation markers. Only rows matching both exact predicates above were deleted. The dispatch rows and their quantities were not changed.

## Post-correction verification

Read-only verification after deletion returned:
- Remaining rows in exact cancellation batch: **0**
- Dispatch rows preserved for 2026-12-19: **210**
- Dispatch quantity preserved: **4,591.92 MT**

The report's general exclusion of genuinely cancelled invoices remains unchanged. Do not remove or weaken that business rule.

## Runtime verification limitation

An unauthenticated direct RPC check of the Daily Stoppage Report was rejected by the backend with `Active portal account required`. Therefore, the underlying cancellation data correction is verified, but the rendered report output still requires verification from an authenticated Production portal account.

## Safety and operational notes

- This was a narrowly scoped data correction, not a schema/function/RLS/grant change.
- No dispatch invoice rows or quantities were edited.
- No portal deployment or APK release was performed.
- The scheduled 30-minute ERP Import Helper was not changed or interrupted.
- Future cancellation imports should be checked against existing dispatch invoice identities and ERP cancellation evidence before submission; matching a dispatch invoice alone must not be interpreted as proof of cancellation.
