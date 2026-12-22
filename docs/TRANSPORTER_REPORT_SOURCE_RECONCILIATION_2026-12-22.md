# Transporter report source reconciliation — 22 Dec 2026

## Production change

Production Supabase project: `arimgpcocnbuumwfxkmp`

Applied migration version: `20261222134622` (`reconcile_transporter_reports_to_dispatch_sources`).

Only these existing RPCs were replaced, retaining their signatures, JSON response keys, `STABLE` behavior, `SECURITY DEFINER` setting, search path, date-access check, and report permission checks:

- `public.get_transporter_dispatch_report(date)`
- `public.get_transporter_day_wise_report(date)`

Both reports now read invoiced dispatch quantities directly from:

- `private.cement_dispatch_details` using `dispatch_date`
- `private.clinker_dispatch_invoices` using `dispatch_date`

Cancellation exclusion continues through `private.is_cancelled_dispatch_invoice(invoice_no)`. Existing transporter alias normalization is retained. Rows with transporter `Not Available` remain excluded from transporter detail rows while their quantities remain included in grand totals.

The day-wise report retains its existing output contract (`products`, `rows`, `totals`) and uses saved-line product names when present, falling back to product code when the saved-line snapshot has no matching invoice.

## Reconciliation test

Read-only execution with the same report date, **22-Dec-2026**:

| Metric | Cement | Clinker | Combined |
|---|---:|---:|---:|
| On-date quantity | 2,821.64 MT | 1,098.70 MT | **3,920.34 MT** |
| MTD through 22-Dec | 81,230.42 MT | 34,784.78 MT | **116,015.20 MT** |
| FY YTD from 01-Apr | 832,821.59 MT | 316,521.78 MT | **1,149,343.37 MT** |

The updated transporter-dispatch RPC returned the same On Date, MTD, and YTD quantities as independent aggregates of the raw dispatch tables. The day-wise RPC returned **2,821.64 MT cement** and **1,098.70 MT clinker**, matching the same raw dispatch source totals. The day-wise test returned 19 detail rows; the transporter-wise test returned 8 cement and 3 clinker transporter rows.

Before the fix, the 22-Dec transporter reports were short by **763.66 MT** because `report_saved_lines` did not contain all dispatch invoices: 506.56 MT cement and 257.10 MT clinker.

## Scope and safeguards

- No uploaded dispatch rows were changed.
- No import/upload RPCs or the 30-minute upload process were changed.
- No APK or portal frontend files were changed; both clients continue using the same RPC names and response shapes.
- No other report functions, permissions, RLS policies, or Production traffic settings were changed.
- Staging migration remains paused.
