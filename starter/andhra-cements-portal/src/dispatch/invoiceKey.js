/**
 * Invoice matching identity for Cement and Trade/Non-Trade reconciliation.
 * Replace non-breaking spaces, trim outer whitespace and uppercase only;
 * preserve punctuation and ordinary internal spaces.
 */
export function normalizeInvoiceKey(value) {
  return String(value ?? "").replace(/\u00a0/g, " ").trim().toUpperCase();
}
