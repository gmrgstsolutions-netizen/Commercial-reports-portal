/**
 * Invoice matching identity for Cement and Trade/Non-Trade reconciliation.
 * Trim outer whitespace and uppercase only; preserve punctuation and internal spaces.
 */
export function normalizeInvoiceKey(value) {
  return String(value ?? "").replace(/\\u00a0/g, " ").trim().toUpperCase();
}
