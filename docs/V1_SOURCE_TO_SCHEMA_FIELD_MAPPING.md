# V1 Source-to-Schema Field Mapping and Validation Rules

**Date:** 10 December 2026  
**Branch:** `feature/legacy-dispatch-weighbridge-rebuild`  
**Status:** Review specification only. No imports, schema changes, portal changes or deployment are authorized.

## 1. Purpose and safety boundary

This document maps each agreed source workbook field to its V1 dataset and defines source authority, retention, reporting use and validation. It supplements (does not replace) the consolidated storage schema, RPC contract and historical workbook validation gate.

All source values must be preserved in the original row payload with original header spelling. Typed columns are normalized presentation/storage fields; they must not silently replace or discard source content. Do not change the legacy portal, APK, existing Supabase tables/RPCs or production data.

## 2. Common ingestion rules

- Keep the original filename, worksheet, file checksum where available, source row number, original headers, raw row and import batch reference.
- Parse dates using an explicit dataset-specific format and retain the original text in raw payload.
- Parse numeric values without rounding. Never use floating-point formatting as a source of truth; retain decimal precision.
- Normalize invoice keys only by trimming outer whitespace and uppercasing. Preserve punctuation and internal characters.
- Empty source values remain empty; do not convert blank customer/geography fields into dropped rows.
- Keep source columns not listed in the current contract in raw payload and expose them as retained supplementary fields where required.
- Duplicate decisions are made only after source profiling. Never silently discard a row because a candidate key collides.
- All imports first stage and validate. Nothing is reportable until the complete approved batch/workbook publication succeeds.

## 3. Cement Dispatch — authoritative invoice dataset

**Target:** `private.v1_cement_dispatch_invoices`  
**Grain:** candidate one source row per invoice (historical uniqueness still unverified).  
**Canonical report date:** `Dispatchdate`.  
**Quantity:** `Qty`, MT, exact source precision.  
**Authority:** Cement Dispatch is authoritative for Cement invoice values and quantities.

| Source header | Canonical field | Rule |
|---|---|---|
| Billtostatename | bill_to_state_name | Preserve source value |
| Billtostatecode | bill_to_state_code | Preserve source value |
| InvNo | invoice_no / normalized_invoice_no | Required candidate key; trim + uppercase only |
| Dispatchdate | dispatch_date | Required report date; parse source date |
| customercode | customer_code | Blank permitted |
| customername | customer_name | Blank permitted, including GODOWN |
| Warehouse | warehouse | Preserve exact source value |
| ItemCode | item_code | Preserve code; product label is presentation mapping |
| Qty | quantity_mt | Authoritative MT; no rounding |
| HSNcode | hsn_code | Preserve source value |
| saleschannel | sales_channel | Retain DLR, DTR, GODOWN, INS, MSP and any source values |
| Ownregion | own_region | Preserve source value |
| OWNGSTNO | own_gst_no | Preserve source value |
| Partyregion | party_region | Preserve source value |
| PartyGSTNo | party_gst_no | Preserve source value |
| TaxableValue | taxable_value | Preserve numeric precision |
| CGST | cgst | Preserve numeric precision |
| SGST | sgst | Preserve numeric precision |
| IGST | igst | Preserve numeric precision |
| UGST | ugst | Preserve numeric precision |
| TotalTax | total_tax | Preserve numeric precision |
| TotalValue | total_value | Preserve numeric precision |
| Transporter | transporter | Preserve source value |
| VehicleNo | vehicle_no | Preserve source value |
| Shippingstate | shipping_state | Preserve source value |
| CGST14 | cgst_14 | Preserve numeric precision |
| SGST14 | sgst_14 | Preserve numeric precision |
| IGST28 | igst_28 | Preserve numeric precision |
| CGST9 | cgst_9 | Preserve numeric precision |
| SGST9 | sgst_9 | Preserve numeric precision |
| IGST18 | igst_18 | Preserve numeric precision |
| CGST2.5 | cgst_2_5 | Preserve original header in raw payload; numeric precision |
| SGST2.5 | sgst_2_5 | Preserve original header in raw payload; numeric precision |
| IGST5 | igst_5 | Preserve numeric precision |

**Product presentation mapping:** OPC53B → OPC Bulk Cement; PPCB → PPC Bulk Cement; OPC53H → OPC Bag Cement; PPCH and PPCL → PPC Bag Cement. Keep the source ItemCode unchanged.

## 4. Trade / Non-Trade — supplementary Cement enrichment

**Target:** `private.v1_cement_trade_enrichment`  
**Grain:** one supplementary source row; user expects one row per invoice, to be validated.  
**Match:** Cement `InvNo` ↔ Trade/Non-Trade `Invno`, normalized invoice number only.

| Source header | Canonical field | Rule |
|---|---|---|
| OANo | oa_no | Supplementary; fill Cement blank if mapped |
| Dispatchdate | dispatch_date | Retain; never overwrite nonblank Cement date |
| Invno | invoice_no / normalized_invoice_no | Required match key |
| Itemcode | item_code | Supplementary; fill blank only |
| Qty | supplementary_quantity_mt | Reconciliation only; never add to or replace Cement Qty |
| Invoiceamount | invoice_amount | Retain; fill blank only where a matching Cement field exists |
| saleschannel | sales_channel | Fill Cement blank only |
| Packslipno | packslip_no | Fill blank only; retain as supplementary-only if no Cement column |
| Transporter | transporter | Fill blank only |
| TransporterName | transporter_name | Retain; fill a matching blank only |
| warehouse | warehouse | Fill blank only |
| DistrictName | district_name | Retain; fill blank only |
| StateName | state_name | Retain; fill blank only |

Rules:
- Preserve every Cement nonblank value.
- Retain every supplementary-only field on the consolidated invoice/report row.
- Do not create additional Cement dispatch quantity or invoice rows from this dataset.
- Duplicate supplementary keys, missing matches and unexpected unmatched rows are blocking reconciliation errors until resolved; do not select an arbitrary match.

## 5. Clinker Dispatch — independent invoice dataset

**Target:** `private.v1_clinker_dispatch_invoices`  
**Grain:** candidate one row per invoice; source validation required.  
**Canonical report date:** `InvoiceDate`, not `Shippeddate`.  
**Quantity:** `Qty`, MT, exact source precision.

| Source header | Canonical field | Rule |
|---|---|---|
| Invoicetype | invoice_type | Preserve |
| CompanyCode | company_code | Preserve |
| OrderNo | order_no | Preserve |
| InvoiceNo | invoice_no / normalized_invoice_no | Candidate key; invoice number only |
| InvoiceDate | invoice_date | Canonical report date |
| ItemCode | item_code | Preserve |
| Qty | quantity_mt | MT; no rounding |
| psh_vehicleno | vehicle_no | Preserve |
| psh_carriercode | carrier_code | Preserve |
| Warehouse | warehouse | Preserve |
| OU | operating_unit | Preserve |
| Destinationname | destination_name | Preserve |
| Mandalname | mandal_name | Preserve |
| Districtname | district_name | Preserve |
| StateName | state_name | Preserve |
| Shippeddate | shipped_date | Retain separately; not report date |
| destination | destination | Preserve separately from Destinationname |
| Mandalcode | mandal_code | Preserve |
| Districtcode | district_code | Preserve |
| Statecode | state_code | Preserve |
| Customercode | customer_code | Preserve |
| Customername | customer_name | Preserve |

Clinker remains separate from Cement even when invoice numbers overlap. Cancellation by invoice number applies independently to both datasets. Do not route V1 Clinker quantities through legacy `report_saved_lines`.

## 6. Scrap Sales — material line dataset

**Target:** `private.v1_scrap_sales_lines`  
**Grain:** one source material line.  
**Canonical report date:** `InvoiceDate`.  
**Quantity:** preserve source numeric value; **UOM unresolved**. Do not combine quantities across ItemCodes.

| Source header | Canonical field | Rule |
|---|---|---|
| InvNo | invoice_no / normalized_invoice_no | Invoice match key |
| InvoiceDate | invoice_date | Canonical report date |
| ItemCode | item_code / normalized_item_code | Material identity component; preserve source code |
| CustomerCode | customer_code | Preserve |
| CustomerName | customer_name | Preserve |
| VehicleNo | vehicle_no | Preserve |
| DestinationName | destination_name | Preserve |
| MandalName | mandal_name | Preserve |
| DistrictName | district_name | Preserve |
| StateName | state_name | Preserve |
| SalesChannel | sales_channel | Preserve |
| Warehosue | warehouse | Preserve raw misspelling in source payload |
| Quantity | quantity | Exact source numeric value; do not infer UOM |
| BasicValue | basic_value | Line-level financial value |
| CGST | cgst | Line-level financial value |
| SGST | sgst | Line-level financial value |
| IGST | igst | Line-level financial value |
| Tax | tax | Retain as supplied; validate relationship to GST components |
| Totalvalue | invoice_total_value | Invoice-grain value; count once per invoice, not once per item row |

Candidate line key is normalized invoice + normalized item code, **not finalized**. Eight repeated candidate pairs were observed in the legacy-table audit; each must be compared with original workbook rows. Legitimate repeated same-item lines require a stable source line discriminator or an approved alternative key. Never collapse them by assumption.

Before summing invoice totals, validate that repeated Totalvalue values for an invoice are consistent. If inconsistent, block invoice-level financial publication for that invoice pending resolution. Scrap cancellation suppresses all item rows for the invoice. Scrap UOM mapping is deferred until the user supplies item-by-item mappings.

## 7. Dispatch cancellation source

**Target:** `private.v1_dispatch_cancellation_events`  
**Source headers:** `InvoiceType`, `Invoicedate`, `Invoiceno`.

| Source header | Canonical field | Rule |
|---|---|---|
| InvoiceType | invoice_type | Retain source context; not part of match key |
| Invoicedate | invoice_date | Retain source date |
| Invoiceno | invoice_no / normalized_invoice_no | Match by invoice number alone |

A matching cancellation excludes matching Cement and Clinker invoice rows independently, regardless of InvoiceType. If the invoice number exists in both datasets, both are excluded. Preserve unmatched cancellation entries with an unmatched status. Never delete the source dispatch invoice. Corrections are append-only admin actions against cancellation events.

## 8. Scrap cancellation source

**Target:** `private.v1_scrap_cancellation_events`  
**Source header contract:** invoice number is the match field; preserve every other supplied source column in raw payload.

Match normalized invoice number alone. One effective cancellation excludes every Scrap item line for that invoice and affects neither Cement nor Clinker. Keep unmatched entries visible. Corrections are append-only admin actions.

## 9. Under Loading snapshot

**Targets:** `private.v1_under_loading_snapshots` and `private.v1_under_loading_rows`  
**Grain:** one versioned snapshot per explicitly selected applicable date, with source rows beneath it.  
**Quantity:** Qty in MT. Under Loading is not dispatch quantity.

| Source header | Canonical field | Rule |
|---|---|---|
| Statename | state_name | Retain |
| Districtname | district_name | Retain |
| Packslipno | packslip_no | Primary reconciliation key |
| Packslipdate | packslip_date | Parse YYYY-MM-DD; retain raw |
| Truckno | truck_no | Secondary verification key |
| OrderNo | order_no | Retain |
| Orderdate | order_date | Retain |
| Customercode | customer_code | Retain |
| Customername | customer_name | Retain |
| City | city | Retain |
| Qty | quantity_mt | MT; no rounding |
| itemcode | item_code | Retain |
| carriercode | carrier_code | Retain |
| Carriername | carrier_name | Retain |
| Packslipstatus | packslip_status | Retain |

Require the user to select applicable_date. A successful replacement supersedes only the previous committed snapshot for that date; retain all earlier snapshots. Replacement is atomic. When reconciling completed Cement dispatch, match Packslip No first and verify Truck No second. Conflicting, ambiguous or mismatched rows are flagged and retained; never auto-remove them.

## 10. Cross-dataset validation matrix

| Check | Blocking condition | Expected outcome |
|---|---|---|
| Source headers | Required header missing or ambiguous duplicate header | Reject/stage for correction; preserve raw file metadata |
| Dates | Invalid/unparseable canonical report date | Reject affected row; no publication |
| Numeric values | Invalid Qty/value or precision loss | Reject affected row; no rounding |
| Cement key | Blank invoice number or unresolved duplicate normalized key | Block affected publication |
| Cement ↔ Trade | Duplicate supplementary key, duplicate match or unexpected unmatched row | Block consolidated publication pending resolution |
| Cement quantity | Trade Qty differs from Cement Qty | Report reconciliation difference; Cement Qty remains authoritative |
| Clinker key | Blank/duplicate normalized invoice where invoice grain is expected | Block pending source review |
| Scrap line identity | Repeated invoice+item pair | Compare full raw rows; determine duplicate vs legitimate separate line |
| Scrap invoice value | Different Totalvalue values within one invoice | Block invoice-level total for affected invoice |
| Cancellation | Duplicate source event | Idempotent duplicate outcome; retain row audit |
| Cancellation match | No current dispatch/Scrap match | Keep event in register as unmatched |
| Under Loading | Missing applicable date or malformed Packslipdate | Reject snapshot |
| Under Loading match | Packslip/Truck disagreement or ambiguous match | Flag; retain both sides without automatic removal |
| Full workbook | Chunk missing, checksum changed or incomplete reconciliation | Do not publish partial workbook totals |

## 11. Historical reconciliation output required

For each original workbook, produce a validation artifact containing:
- filename, checksum, sheet name, source row count, exact headers and date range;
- per-column blank counts and invalid date/numeric counts;
- normalized duplicate keys with source row numbers and full-row comparisons;
- row counts and Qty/value totals by month, product/item and dataset;
- Cement-to-Trade match, missing, duplicate and conflict counts;
- dispatch/Scrap cancellation matched and unmatched counts;
- Scrap repeated invoice/item classification and invoice Totalvalue consistency;
- Under Loading snapshot date, row count and Packslip/Truck conflict list;
- explicit inserted/updated/skipped/rejected preview before any approved commit.

No source workbook should be marked validated based only on live table counts or report aggregates.

## 12. Release gates

1. Obtain the complete original historical source workbooks from 2023 onward.
2. Run this mapping against every worksheet and record header deviations.
3. Resolve candidate identities, especially the eight repeated Scrap invoice/item pairs.
4. Confirm decimal precision, date formats, blank-key behavior and source row grain.
5. Produce independent reconciliation evidence for each dataset and financial period.
6. Review the proposed import/report API and security boundaries.
7. Obtain explicit approval before preparing or applying any Supabase migration or importing data.

**No Supabase changes, historical imports, production writes, old portal changes, APK changes or deployments are part of this document.**
