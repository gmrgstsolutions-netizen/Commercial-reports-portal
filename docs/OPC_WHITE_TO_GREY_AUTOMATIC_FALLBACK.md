# OPC White to OPC Grey automatic stock fallback

## Rule

OPC53H dispatch sold through INS/MSP consumes OPC White bags first. When the available OPC White stock is exhausted, the remaining same-day OPC bag requirement must immediately move to OPC Grey bags. OPC White and OPC Grey closing stock must not become negative while the other bag type has available stock.

## Existing source mapping

- OPC White is configured for product code `OPC53H` and channels `INS`, `MSP`.
- OPC Yellow is configured for `OPC53H` and channels `DLR`, `DTR`, `GODOWN`.
- OPC Grey has no independent dispatch product/channel mapping in the bag master. Before this change it therefore received no dispatch-derived consumption, even when OPC White stock was exhausted.
- All three OPC bag types use 20 bags/MT and a 0.04% damage rate.

## Implementation

Migrations:
- `20261217010000_switch_opc_white_to_grey_when_stock_exhausted.sql`
- `20261217020000_reserve_opc_bag_damages_before_stock_exhaustion.sql`
- `20261217030000_reserve_opc_grey_damages_before_stock_exhaustion.sql`
- `20261217040000_flag_opc_grey_fallback_shortage.sql`

The staging `private.packing_bag_usage_daily` calculation now:
1. Preserves actual historical uploads through 18-Nov-2026.
2. Uses uploaded consumption when present and otherwise dispatch-derived OPC53H INS/MSP demand after 18-Nov.
3. Allocates OPC White consumption only up to available White stock, reserving the applicable 0.04% damage quantity.
4. Transfers remaining OPC White demand to OPC Grey on the same date.
5. Applies the Grey damage rate to the fallback quantity.
6. Caps each bag type's consumption and damages at its available stock, preventing negative closing stock. If Grey stock is insufficient, the remaining demand is not silently deducted from a negative balance.

The public stock statement already reads `private.packing_bag_usage_daily`; the daily bag ledger now also exposes the fallback as `Dispatch-derived · OPC White fallback` and identifies White-side overflow as shifted to Grey.

## Staging test

A synthetic 14,750-NOS OPC White usage row for 13-Dec-2026 was inserted inside a transaction and rolled back immediately after checking the function output. Staging had 2,590 NOS of OPC White available at that point in the test fixture.

Expected and observed allocation:
- OPC White consumption: 2,589 NOS
- OPC White damages: 1 NOS
- OPC White closing stock: 0 NOS
- OPC Grey fallback consumption: 12,161 NOS
- OPC Grey damages: 5 NOS
- OPC Grey closing stock: 387,834 NOS (from 400,000 NOS available in the test fixture)

The temporary row was confirmed absent after rollback. No historical upload, receipt, opening balance, production statement, or production database record was changed.

## Important data boundary

At the time of this change, staging dispatch uploads were present only through 12-Dec-2026. The production 15-Dec stock statement shows additional OPC White consumption, but the date-wise dispatch source for 13-15 Dec is still missing from staging. The automatic switch will apply when those source dispatch rows are uploaded; this change does not invent those missing daily transactions.
