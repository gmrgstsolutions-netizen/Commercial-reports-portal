import { normalizeInvoiceKey } from "./invoiceKey.js";

const clean = value => String(value ?? "").replace(/\u00a0/g, " ").trim();
const norm = value => clean(value).toLowerCase().replace(/[^a-z0-9]/g, "");
const empty = value => value === null || value === undefined || clean(value) === "";
const numeric = value => {
  if (empty(value)) return null;
  const parsed = Number(String(value).replace(/,/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
};

/**
 * Reconcile two already-parsed invoice workbooks.
 * Cement remains authoritative; Trade/Non-Trade can only fill blank shared
 * fields and contributes its supplementary-only columns without adding Qty.
 */
export function reconcileInvoiceRows(cement, trade, isValidDate) {
  const issues = [];
  const index = (source, label, invoiceHeader, dateHeader, itemHeader, qtyHeader) => {
    const invoiceColumn = source.headers.find(header => norm(header) === norm(invoiceHeader));
    const dateColumn = source.headers.find(header => norm(header) === norm(dateHeader));
    const itemColumn = source.headers.find(header => norm(header) === norm(itemHeader));
    const qtyColumn = source.headers.find(header => norm(header) === norm(qtyHeader));
    const rowsByInvoice = new Map();

    for (const row of source.rows) {
      const key = normalizeInvoiceKey(row.record[invoiceColumn]);
      if (!key) {
        issues.push(label + " row " + row.excelRow + ": invoice number missing.");
        continue;
      }
      if (rowsByInvoice.has(key)) {
        issues.push(label + " workbook has duplicate invoice " + key + " at rows " + rowsByInvoice.get(key).excelRow + " and " + row.excelRow + ".");
      } else {
        rowsByInvoice.set(key, row);
      }
      if (!isValidDate(row.record[dateColumn])) issues.push(label + " row " + row.excelRow + ": " + dateHeader + " is blank or invalid.");
      if (empty(row.record[itemColumn])) issues.push(label + " row " + row.excelRow + ": " + itemHeader + " is blank.");
      const quantity = numeric(row.record[qtyColumn]);
      if (quantity === null || quantity <= 0) issues.push(label + " row " + row.excelRow + ": Qty must be a valid positive number.");
    }
    return { rowsByInvoice, invoiceColumn, qtyColumn };
  };

  const cementIndex = index(cement, "Cement", "InvNo", "Dispatchdate", "ItemCode", "Qty");
  const tradeIndex = index(trade, "Trade/Non-Trade", "Invno", "Dispatchdate", "Itemcode", "Qty");
  const unmatchedC = [...cementIndex.rowsByInvoice.keys()].filter(key => !tradeIndex.rowsByInvoice.has(key));
  const unmatchedT = [...tradeIndex.rowsByInvoice.keys()].filter(key => !cementIndex.rowsByInvoice.has(key));
  if (unmatchedC.length) issues.push(unmatchedC.length + " Cement invoices have no Trade/Non-Trade match: " + unmatchedC.slice(0, 12).join(", ") + (unmatchedC.length > 12 ? " …" : ""));
  if (unmatchedT.length) issues.push(unmatchedT.length + " Trade/Non-Trade invoices have no Cement match: " + unmatchedT.slice(0, 12).join(", ") + (unmatchedT.length > 12 ? " …" : ""));

  const cementHeaderByNorm = new Map(cement.headers.map(header => [norm(header), header]));
  const tradeOnly = trade.headers.filter(header => !cementHeaderByNorm.has(norm(header)));
  const outputHeaders = [...cement.headers, ...tradeOnly];
  const rows = [];
  let filledFieldCount = 0;
  let quantityDifferenceCount = 0;

  for (const [key, cementRow] of cementIndex.rowsByInvoice) {
    const tradeRow = tradeIndex.rowsByInvoice.get(key);
    if (!tradeRow) continue;
    const merged = { ...cementRow.record };
    for (const tradeHeader of trade.headers) {
      const cementHeader = cementHeaderByNorm.get(norm(tradeHeader));
      if (cementHeader) {
        if (empty(merged[cementHeader]) && !empty(tradeRow.record[tradeHeader])) {
          merged[cementHeader] = tradeRow.record[tradeHeader];
          filledFieldCount++;
        }
      } else {
        merged[tradeHeader] = tradeRow.record[tradeHeader] ?? "";
      }
    }
    const record = {};
    cement.headers.forEach(header => { record[header] = merged[header] ?? ""; });
    tradeOnly.forEach(header => { record[header] = merged[header] ?? ""; });
    const cementQty = cementRow.record[cementIndex.qtyColumn];
    const tradeQty = tradeRow.record[tradeIndex.qtyColumn];
    const cementNumber = numeric(cementQty);
    const tradeNumber = numeric(tradeQty);
    if (cementNumber !== null && tradeNumber !== null && cementNumber !== tradeNumber) quantityDifferenceCount++;
    rows.push({
      key,
      cementRow: cementRow.excelRow,
      tradeRow: tradeRow.excelRow,
      cementQty,
      tradeQty,
      record
    });
  }

  return {
    issues, unmatchedC, unmatchedT, tradeOnly, outputHeaders, rows,
    filledFieldCount, quantityDifferenceCount
  };
}
