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

test("preserves internal spaces and replaces non-breaking outer spaces", () => {
  assert.equal(normalizeInvoiceKey(String.fromCharCode(160) + " inv 001 " + String.fromCharCode(160)), "INV 001");
});

test("returns an empty key for nullish values", () => {
  assert.equal(normalizeInvoiceKey(null), "");
  assert.equal(normalizeInvoiceKey(undefined), "");
});
