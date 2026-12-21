# Clinker customer-wise read-path audit — 20 December 2026

Branch: `work/production-dispatch-read-path-audit`

## Read-only Production comparison

Report date: 20-Dec-2026. No function was replaced and no data was changed.

| Metric | Existing live helper | Candidate hybrid read |
|---|---:|---:|
| On-date MT | 1,253.60 | 2,034.88 |
| MTD MT | 30,375.98 | 32,183.62 |
| FY YTD MT | 377,680.54 | 379,451.12 |
| Customer rows | 5 | 5 |

The candidate result was evaluated as a read-only SELECT using the SQL body from the candidate migration. The existing helper was also read directly. This is a comparison against the current Production data, not a user-session test of the public wrapper.

## Candidate source composition

For the same report date, the final read-only source aggregation returned:

| Source | On-date MT | MTD MT | FY YTD MT | Rows |
|---|---:|---:|---:|---:|
| Dedicated current Clinker invoices, excluding cancelled invoice numbers | 2,034.88 | 32,183.62 | 313,920.62 | 8,665 |
| Legacy rows unmatched by invoice identity or normalized vehicle/date/quantity, excluding cancelled source refs | 0 | 0 | 65,530.50 | 1,817 |

The candidate hybrid output is therefore the dedicated current source plus unmatched legacy history. The final read-only comparison after invoice-identity, exact vehicle/date/quantity, split-load and cancellation protections returned 2,034.88 MT on-date, 32,183.62 MT MTD and 379,451.12 MT FY YTD, with five customer rows. Source composition was 8,665 dedicated rows / 313,920.62 MT FY YTD plus 1,817 unmatched legacy rows / 65,530.50 MT FY YTD. An earlier intermediate aggregation showed 65,567.56 MT before the final 37.06 MT split-load aggregate exclusion; that intermediate figure is superseded and must not be used as the final candidate total. The live helper is still based on legacy quantities, which explains why its date and MTD figures differ from the current dedicated source.

## Additional hardening

The candidate and draft SQL now suppress a legacy row if either:
1. its normalized `source_ref` matches a dedicated Clinker `invoice_no`; or
2. dispatch date, quantity and normalized vehicle key match one dedicated invoice; or
3. the normalized vehicle/date aggregate across dedicated invoices matches the legacy row quantity within 0.01 MT (split-load protection).

This avoids double counting where invoice identity is available but legacy vehicle/date/quantity details differ. The candidate SELECT passed PostgreSQL `EXPLAIN (COSTS OFF)` against the Production schema after this change. The read-only query planner used the dedicated invoice primary-key index for invoice matching.

A separate heavier diagnostic attempting to classify every legacy row by match type hit the database statement timeout. It was not retried. No DML was executed. The candidate migration was further hardened in commits `daf2376676fd0e4248b9f2da6ccf734dda81caba` and `b7be938332f54ea659e6f5330609a36298eaa9aa` to exclude cancelled dedicated invoices from exact matching, split-load aggregation and customer enrichment.

## Regression test readiness

The following fixture cases are required before Production approval:

| Fixture | Expected result | Status |
|---|---|---|
| Legacy `source_ref` matches a dedicated invoice number | Suppress legacy row; count dedicated invoice once | Not executed in isolated PostgreSQL |
| Exact normalized vehicle/date/quantity match | Suppress legacy row; count dedicated invoice once | Not executed in isolated PostgreSQL |
| Multiple dedicated split invoices aggregate to legacy quantity within 0.01 MT | Suppress legacy aggregate; count split invoices once | Not executed in isolated PostgreSQL |
| Dedicated invoice is cancelled | Exclude it from current totals, matching and customer enrichment | Not executed in isolated PostgreSQL |
| Legacy row has no invoice or vehicle/date/quantity match | Retain legacy row, subject to report-period bounds | Not executed in isolated PostgreSQL |
| Split invoices resolve to more than one customer | Do not assign an ambiguous customer from the split match | Not executed in isolated PostgreSQL |
| FY start, month boundary and pre-FY report dates | Preserve report-date, MTD and FY YTD boundaries | Not executed in isolated PostgreSQL |

No isolated PostgreSQL test database is currently available in this workflow. Production was not used for fixture DML; only the read-only source comparison and EXPLAIN were performed. Creating a Supabase development branch/database may incur cost and requires a separate decision. Static review and Production query planning are not substitutes for executing these fixture tests.

## Access and contract observations

- `public.get_clinker_customer_report(date)` checks date access and requires an active admin or a viewer with `clinker_customer` report permission, then calls the private helper.
- The public wrapper's JSON return type is `jsonb`; its expected payload includes `report_date`, `fy_start`, `uom`, `rows`, and `totals`.
- A direct unauthenticated call to `public.get_latest_data_upload_details()` was rejected by its existing `Active report access required` guard. The portal must call it through the authenticated client session. This was an expected access-control response, not an RPC defect.
- Authenticated viewer/admin end-to-end checks have not been run. No test account credentials were accessed.

## Remaining validation before Production approval

1. Run the fixture cases above in an isolated PostgreSQL database.
2. Compare full row-level JSON and totals for several report dates, including FY start, month boundary, and a pre-FY date.
3. Test public wrapper access with an authorized admin and authorized viewer, plus a viewer without report permission.
4. Confirm expected business treatment of the 65,530.50 MT unmatched legacy FY history with Commercial before deployment.
5. Build the portal and run the authenticated UI integration checks.

## Safety

This audit used SELECT and EXPLAIN only. No Production function, table, row, grant, RLS policy, portal deployment, APK, Import Helper configuration, or Windows scheduled task was changed. The 30-minute Production Import Helper remains undisturbed. Staging remains paused.
