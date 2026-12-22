# Production-source audit and regression notes

## Scope and safety boundary

- Approved source base: `source-import/starter-portal-2026-11-21`.
- Working branch: `fix/production-source-audit-2026-12-22`.
- This is source-only work. It does not deploy the replacement portal, modify the live ChatGPT Site, change traffic, update the APK, or alter the existing Windows scheduled task.
- No Supabase schema, table data, RPC definition, grant, RLS policy, or Production configuration is changed by these commits.
- No staging project or staging deployment is used.

## Implemented source corrections

### Packing Plant running-hours and stoppage screen

- Align P3 target range to 133–137 TPH.
- Align Bulk target range to 116–120 TPH.
- Load and retain all manually entered stoppages (`auto_generated = false`) for the selected shift.
- Subtract retained manual stoppage intervals from unassigned running-hour gaps; only the remaining portions are classified as Planned – No trucks for loading.
- Submit the complete intended manual + generated stoppage list through the existing `replace_packing_plant_shift_stoppages(p_shift_id, p_stoppages)` RPC. This uses the existing atomic replacement contract and allows its existing auto-cleaning synchronization to run.
- Reject overlapping manual stoppages and running intervals before save.
- Existing legacy no-trucks rows without an `auto_generated` marker are preserved rather than guessed to be disposable. Review these rows separately before changing historical intervals.

## Regression checks

Run from `starter/andhra-cements-portal`:

```sh
npm test
npm run build
```

The unit tests cover empty input, a manual stop splitting a gap, overlapping manual stops, invalid intervals, and stops extending beyond a gap.

## Production database findings requiring separately approved database work

The read-only Production audit identified report-function defects that cannot be corrected by a browser-source-only commit:

- Cement invoice-wise report functions do not exclude cancelled invoice numbers.
- Transporter dispatch report includes linked cancelled Cement dispatch lines (5 current matches, 112.82 MT in the inspected data).
- Trade/Non-Trade cancellation matching uses source reference only and lacks linked-line fallback.
- Under Loading latest snapshot includes 7 Cement packslip matches totalling 124 MT.
- Cement save RPC maps `invoice_amount` from `total_value` when present.
- Weighbridge pending-report function uses inconsistent completed/pending material normalization.

These require separate review and explicit approval before any Production database function changes. Do not execute migrations or alter Production RPCs as part of this source-only work.

## Not yet implemented

- Dispatch and Weighbridge upload screens are incomplete in this starter workspace.
- Cancelled Invoice, Scrap upload and complete ERP import workflows are not yet connected.
- Bag ledger historical cutoff, grey-bag fallback and non-negative stock enforcement require separate calculation/database design work.
- No APK build, Production deployment, live portal replacement or scheduler change is authorized by this work.
