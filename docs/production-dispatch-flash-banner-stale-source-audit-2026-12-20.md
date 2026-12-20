# Android automatic dispatch flash-banner stale-source audit — 20 December 2026

## Finding

The Android app calls `public.get_app_flash_messages()` from `MainActivity.loadFlashMessages()`. The current Production function generates automatic Cement and Clinker banners from `private.report_saved_lines` (`kind='invoiced'`). That is a legacy report table and is not the authoritative live source written by the current Dispatch Import Helper.

The read-only comparison below confirms the discrepancy for the India-local report date 20-Dec-2026:

| Category | Legacy `report_saved_lines` | Dedicated current source |
|---|---:|---:|
| Cement dispatch today | 2,709.18 MT | 4,099.72 MT |
| Clinker dispatch today | 1,253.60 MT | 1,928.96 MT |

Combined legacy total: 3,962.78 MT. Combined dedicated-source total: 6,028.68 MT.

Production automatic flash settings were read only: Cement target 4,000 MT; Clinker target 1,500 MT; automatic banners enabled. No active manual flash messages were found in the read-only check.

The exact 2,709.18 MT figure reported by the user is the legacy Cement sum, which identifies the stale calculation.

## Correct source

- Cement: `private.cement_dispatch_details`, excluding cancelled invoices using `private.cancelled_dispatch_invoices`.
- Clinker: `private.clinker_dispatch_invoices`, excluding cancelled invoices using the same cancellation table.

The dedicated-source read-only query was compared with the existing `public.get_state_district_report(date)` source contract.

## Draft

`docs/sql-drafts/20261220_fix_app_flash_messages_to_dedicated_dispatch_sources_DRAFT_NOT_FOR_EXECUTION.sql`

The draft updates all three automatic banner aggregations:
1. Today's dispatch total.
2. Highest/lowest dispatch day in the current month.
3. Highest/lowest dispatch month in the current financial year.

It preserves the existing function signature, authentication guard, `SECURITY DEFINER`, fixed `search_path`, target values, message priorities/styles, and manual messages.

## Production boundary

**Not applied.** The current Production `public.get_app_flash_messages()` remains unchanged pending explicit approval. No Production table, data, grant, RLS, Import Helper, portal deployment, or APK installation was changed by this audit.

After approval, apply only the isolated `public.get_app_flash_messages()` function definition from the draft, then verify its authenticated response and compare the displayed banner with the dedicated source totals. Do not apply the combined dashboard repair draft as part of this operation.
