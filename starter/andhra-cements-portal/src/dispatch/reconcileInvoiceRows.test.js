import test from "node:test";
import assert from "node:assert/strict";
import { reconcileInvoiceRows } from "./reconcileInvoiceRows.js";

const headersC = ["InvNo", "Dispatchdate", "ItemCode", "Qty", "CustomerName", "Warehouse"];
const headersT = ["Invno", "Dispatchdate", "Itemcode", "Qty", "CustomerName", "Packslipno", "DistrictName"];
const source = (headers, rows) => ({
  headers,
  rows: rows.map(([excelRow, values]) => ({
    excelRow,
    record: Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""]))
  }))
});
const validDate = value => value === "2026-12-01" || value === 46357;
const reconcile = (cementRows, tradeRows) => reconcileInvoiceRows(
  source(headersC, cementRows),
  source(headersT, tradeRows),
  validDate
);

test("matches invoice numbers case-insensitively and trims outer spaces", () => {
  const result = reconcile(
    [[2, [" INV-001 ", "2026-12-01", "OPC53H", 10, "Buyer", "WH1"]]],
    [[2, ["inv-001", "2026-12-01", "OPC53H", 10, "Buyer", "PS-1", "District"]]]
  );
  assert.equal(result.rows.length, 1);
  assert.equal(result.rows[0].key, "INV-001");
  assert.deepEqual(result.issues, []);
});

test("fills blank Cement fields but never overwrites nonblank Cement values", () => {
  const result = reconcile(
    [[2, ["INV-002", "2026-12-01", "OPC53H", 12.5, "Cement Buyer", ""]]],
    [[2, ["INV-002", "2026-12-01", "OPC53H", 99, "Trade Buyer", "PS-2", "District"]]]
  );
  assert.equal(result.rows[0].record.CustomerName, "Cement Buyer");
  assert.equal(result.rows[0].record.Warehouse, "");
  assert.equal(result.rows[0].record.Packslipno, "PS-2");
  assert.equal(result.rows[0].record.DistrictName, "District");
  assert.equal(result.filledFieldCount, 0);
  assert.equal(result.quantityDifferenceCount, 1);
  assert.equal(result.rows[0].record.Qty, 12.5);
});

test("enriches a blank shared field from Trade/Non-Trade", () => {
  const result = reconcile(
    [[2, ["INV-003", "2026-12-01", "OPC53H", 8, "", "WH3"]]],
    [[2, ["INV-003", "2026-12-01", "OPC53H", 8, "Supplementary Buyer", "PS-3", "District"]]]
  );
  assert.equal(result.rows[0].record.CustomerName, "Supplementary Buyer");
  assert.equal(result.filledFieldCount, 1);
});

test("reports unmatched invoices on either side and does not fabricate matches", () => {
  const result = reconcile(
    [[2, ["C-ONLY", "2026-12-01", "OPC53H", 1, "", ""]]],
    [[2, ["T-ONLY", "2026-12-01", "OPC53H", 1, "", "", ""]]]
  );
  assert.deepEqual(result.unmatchedC, ["C-ONLY"]);
  assert.deepEqual(result.unmatchedT, ["T-ONLY"]);
  assert.equal(result.rows.length, 0);
  assert.equal(result.issues.length, 2);
});

test("rejects duplicate invoice identities and zero, negative, or invalid quantities", () => {
  const result = reconcile(
    [
      [2, ["DUP-1", "2026-12-01", "OPC53H", 1, "", ""]],
      [3, [" dup-1 ", "2026-12-01", "OPC53H", 0, "", ""]]
    ],
    [[2, ["DUP-1", "2026-12-01", "OPC53H", -2, "", "", ""]]]
  );
  assert.ok(result.issues.some(issue => issue.includes("duplicate invoice DUP-1")));
  assert.ok(result.issues.some(issue => issue.includes("row 3: Qty must be a valid positive number")));
  assert.ok(result.issues.some(issue => issue.includes("row 2: Qty must be a valid positive number")));
});

test("audits date, item-code and quantity differences while keeping Cement authoritative", () => {
  const result = reconcile(
    [[2, ["INV-004", "2026-12-01", "OPC53H", 10, "Buyer", "WH4"]]],
    [[2, ["INV-004", "2026-12-02", "PPCB", 9.5, "Buyer", "WH4", "PS-4"]]]
  );
  assert.equal(result.rows.length, 1);
  assert.equal(result.dateDifferenceCount, 1);
  assert.equal(result.itemCodeDifferenceCount, 1);
  assert.equal(result.quantityDifferenceCount, 1);
  assert.equal(result.rows[0].record.Dispatchdate, "2026-12-01");
  assert.equal(result.rows[0].record.ItemCode, "OPC53H");
  assert.equal(result.rows[0].record.Qty, 10);
  assert.equal(result.rows[0].dateDiffers, true);
  assert.equal(result.rows[0].itemCodeDiffers, true);
  assert.equal(result.rows[0].quantityDiffers, true);
});

test("does not flag equivalent Excel date serial and ISO date values", () => {
  const serialForDec1 = 46357;
  const result = reconcile(
    [[2, ["INV-005", "2026-12-01", "OPC53H", 10, "Buyer", "WH5"]]],
    [[2, ["INV-005", serialForDec1, "OPC53H", 10, "Buyer", "WH5", "PS-5"]]]
  );
  assert.equal(result.dateDifferenceCount, 0);
});
