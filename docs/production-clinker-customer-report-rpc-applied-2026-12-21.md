# Production Clinker customer report RPC update — 2026-12-21

## Approval and scope
The user explicitly approved:
- Retaining unmatched legitimate legacy Clinker history alongside the dedicated current invoice source (previous read-only audit estimate: 65,530.50 MT FY YTD).
- Replacing only `private.clinker_customer_report_data(date)` in Production.

Applied to Supabase Production project `arimgpcocnbuumwfxkmp` on 2026-12-21 using migration `hybrid_clinker_customer_report_source_20261221`.

No table data, schema objects other than this function, grants, RLS policies, public wrapper, portal deployment, APK, or scheduled Import Helper settings were changed.

## Implementation
Versioned source: `supabase/migrations/20261221170000_hybrid_clinker_customer_report_source.sql`.

The hybrid read:
- Reads current FY dedicated invoices from `private.clinker_dispatch_invoices`.
- Retains unmatched historical/current legacy rows from `private.report_saved_lines`.
- Suppresses duplicate legacy rows by normalized invoice identity, exact vehicle/date/quantity, and split-load aggregate vehicle/date matching.
- Excludes cancelled invoices in current rows, match candidates, and legacy source references.
- Preserves customer grouping and on-date / MTD / FY YTD JSON contract.

## Post-apply verification
Read-only metadata check confirms:
- Signature: `private.clinker_customer_report_data(date)`
- Owner: `postgres`
- Security: invoker (`prosecdef=false`)
- Volatility: `STABLE`
- Fixed search_path: `pg_catalog, public, private`
- ACL unchanged: `{postgres=X/postgres}`
- Public wrapper `public.get_clinker_customer_report(date)` remains unchanged and still checks viewer date access plus admin or explicit `clinker_customer` permission.

For report date 2026-12-20, immediate post-apply helper result:
- On date: 2,211.16 MT
- MTD: 32,359.90 MT
- FY YTD: 379,627.40 MT
- Customer groups: 5

A follow-up source breakdown confirms 61 non-cancelled dedicated invoice rows totaling 2,211.16 MT for 2026-12-20; the duplicate-safe unmatched legacy branch contributed 0 MT on that date. This differs from the earlier read-only candidate snapshot (2,034.88 MT on-date), indicating the live dedicated source changed between the earlier audit and post-apply verification. The post-apply result matches the current live dedicated-source total.

The earlier FY candidate audit figure of 379,451.12 MT is therefore a historical snapshot, not the post-apply current total. Reconcile the current FY total against the live portal after an authenticated user-session test.

## Verification limitations / remaining
- The private helper was invoked directly in a read-only query and returned valid JSON with 5 customer groups and expected totals.
- The public wrapper definition was inspected but not end-to-end invoked with an authenticated admin/viewer JWT. Its access checks remain unchanged; user-session verification is still required.
- Isolated PostgreSQL fixture execution was not available before application. Existing static regression review and prior Production EXPLAIN validation are not equivalent to executed fixture tests. Add isolated fixture coverage when a disposable PostgreSQL environment is available.
- No portal deployment was performed. The existing portal calls the public wrapper; users should refresh/reopen the report after the next authenticated runtime check.
- Existing 30-minute Import Helper was not modified or interrupted.
