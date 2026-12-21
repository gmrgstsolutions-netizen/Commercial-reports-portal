# Legacy Report Menu Audit — 21 December 2026

## Scope
Reviewed the Production-oriented source branch `work/production-dispatch-read-path-audit` for user-facing report selectors and navigation. This audit is source-only; it does not deploy the portal or change Production data.

## Findings
- The top-level portal report navigation no longer includes Historical Diagnostics.
- Packing Plant report selector contains only current operational reports: Daily Packing Production, Daily Stoppage Report, Packer-wise Stoppage Report, Daily Packer Running Hours Report, Packing Plant Performance Report, Daily Packing Summary, Dispatch-derived Production, Day Dispatches, Weighbridge Raw Material Receipts, and Monthly / FY Packing Performance.
- Historical production and stoppage data remain inputs to current reports where the approved reporting rules require historical continuity. They are not exposed as separate legacy report choices.
- Historical Grade-wise Production & Running Hours and Historical Packer-wise Stoppage Reasons are administrator-only upload workflows under Uploads, not report-menu entries. They are retained to support historical data maintenance and are not removed by this visibility rule.

## Rule
Legacy, old, historical-only, and diagnostic report entries must not appear as user-facing report choices. Historical source data and explicitly authorized historical upload workflows may remain available for data continuity and maintenance. Do not delete source rows or remove upload workflows merely because their data is historical.

## Verification
Source inspection confirmed the current Packing Plant report selector contains the ten report choices listed above. The portal source build is build-only and does not deploy Production.
