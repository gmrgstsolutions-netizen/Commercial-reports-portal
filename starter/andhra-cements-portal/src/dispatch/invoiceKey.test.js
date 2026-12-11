import test from "node:test";
import assert from "node:assert/strict";
import { normalizeInvoiceKey } from "./invoiceKey.js";

test("trims outer whitespace and uppercases invoice references", () => {
  assert.equal(normalizeInvoiceKey("  inv-2026-001  "), "INV-2026-001");
});

test("preserves punctuation as part of invoice identity", () => {
  assert.notEqual(normalizeInvoiceKey("INV-001"), normalizeInvoiceKey("INV001"));
  assert.notEqual(normalizeInvoiceKey("A/B-10"), normalizeInvoiceKey("AB10"));
});

test("normalizes non-breaking spaces without removing internal spaces", () => {
  const nbsp = String.fromCharCode(160);
  assert.equal(normalizeInvoiceKey(nbsp + " inv 001 " + nbsp), "INV 001");
  assert.equal(normalizeInvoiceKey("INV" + nbsp + "001"), "INV 001");
});

test("returns an empty key for nullish values", () => {
  assert.equal(normalizeInvoiceKey(null), "");
  assert.equal(normalizeInvoiceKey(undefined), "");
});
