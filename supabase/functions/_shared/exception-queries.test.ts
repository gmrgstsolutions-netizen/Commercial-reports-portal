import { assertEquals, assertThrows } from "jsr:@std/assert@1.0.10";
import { mapBlankReferenceException, mapScrapDuplicateException, mapScrapInvoiceTotalConflictException, mapDuplicateInvoiceKeyException, mapCancellationMatchException, mapInvalidQuantityException, mapAmbiguousNormalizedReferenceException } from "./exception-queries.ts";

Deno.test("blank-reference exception mapper exposes stable hashed IDs only", () => {
  const mapped = mapBlankReferenceException({
    source_key: "cement",
    source_record_hash: "0123456789abcdef0123456789abcdef",
    source_date: "2026-11-15",
    cursor_key: "cement:0123456789abcdef0123456789abcdef",
  });
  assertEquals(mapped.source_key, "cement");
  assertEquals(mapped.source_record_id, "cement:0123456789abcdef0123456789abcdef");
  assertEquals(mapped.source_date, "2026-11-15");
  assertEquals(mapped.reason_code, "BLANK_INVOICE_REFERENCE");
  assertEquals(mapped.severity, "warning");
  assertEquals("cursor_key" in mapped, true);
});

Deno.test("blank-reference exception mapper rejects untrusted source IDs", () => {
  assertThrows(() => mapBlankReferenceException({
    source_key: "profiles",
    source_record_hash: "not-a-hash",
    source_date: null,
    cursor_key: "profiles:bad",
  }));
});


Deno.test("Scrap duplicate exception mapper preserves pair counts without raw invoice data", () => {
  const mapped = mapScrapDuplicateException({
    source_record_hash: "abcdef0123456789abcdef0123456789",
    source_date: "2026-11-18",
    duplicate_count: "2",
    raw_pair_variant_count: "1",
    cursor_key: "scrap_duplicate:abcdef0123456789abcdef0123456789",
  });
  assertEquals(mapped.source_key, "scrap");
  assertEquals(mapped.source_record_id, "scrap_duplicate:abcdef0123456789abcdef0123456789");
  assertEquals(mapped.duplicate_count, 2);
  assertEquals(mapped.raw_pair_variant_count, 1);
  assertEquals(mapped.severity, "warning");
  assertEquals(mapped.reason_code, "DUPLICATE_SCRAP_INVOICE_ITEM_KEY");
});

Deno.test("Scrap duplicate exception mapper marks normalized multi-pair groups for review", () => {
  const mapped = mapScrapDuplicateException({
    source_record_hash: "abcdef0123456789abcdef0123456789",
    source_date: null,
    duplicate_count: "3",
    raw_pair_variant_count: "2",
    cursor_key: "scrap_duplicate:abcdef0123456789abcdef0123456789",
  });
  assertEquals(mapped.severity, "review");
});

Deno.test("Scrap duplicate exception mapper rejects invalid duplicate counters", () => {
  assertThrows(() => mapScrapDuplicateException({
    source_record_hash: "abcdef0123456789abcdef0123456789",
    source_date: null,
    duplicate_count: "1",
    raw_pair_variant_count: "1",
    cursor_key: "scrap_duplicate:abcdef0123456789abcdef0123456789",
  }));
});


Deno.test("Scrap duplicate exception mapper returns one stable row per invoice-item group", () => {
  const mapped = mapScrapDuplicateException({
    source_record_hash: "1f10838a6be37dc0aca15cc83740e7fb",
    source_date: "2026-11-18",
    duplicate_count: "2",
    raw_pair_variant_count: "1",
    cursor_key: "scrap_duplicate:1f10838a6be37dc0aca15cc83740e7fb",
  });
  assertEquals(mapped.source_record_id, "scrap_duplicate:1f10838a6be37dc0aca15cc83740e7fb");
  assertEquals(mapped.duplicate_count, 2);
  assertEquals(mapped.raw_pair_variant_count, 1);
});


Deno.test("Scrap invoice total conflict mapper preserves exact decimal values", () => {
  const mapped = mapScrapInvoiceTotalConflictException({
    source_record_hash: "abcdef0123456789abcdef0123456789",
    source_date: "2026-11-18",
    line_count: "3",
    total_value_variant_count: "2",
    minimum_total_value: "1200.00",
    maximum_total_value: "1300.50",
    cursor_key: "scrap_total_conflict:abcdef0123456789abcdef0123456789",
  });
  assertEquals(mapped.source_key, "scrap");
  assertEquals(mapped.reason_code, "SCRAP_INVOICE_TOTAL_CONFLICT");
  assertEquals(mapped.severity, "review");
  assertEquals(mapped.line_count, 3);
  assertEquals(mapped.total_value_variant_count, 2);
  assertEquals(mapped.minimum_total_value, "1200.00");
  assertEquals(mapped.maximum_total_value, "1300.50");
});

Deno.test("Scrap invoice total conflict mapper rejects a single total variant", () => {
  assertThrows(() => mapScrapInvoiceTotalConflictException({
    source_record_hash: "abcdef0123456789abcdef0123456789",
    source_date: null,
    line_count: "3",
    total_value_variant_count: "1",
    minimum_total_value: "1200.00",
    maximum_total_value: "1200.00",
    cursor_key: "scrap_total_conflict:abcdef0123456789abcdef0123456789",
  }));
});

Deno.test("Scrap invoice total conflict mapper rejects unsafe decimal output", () => {
  assertThrows(() => mapScrapInvoiceTotalConflictException({
    source_record_hash: "abcdef0123456789abcdef0123456789",
    source_date: null,
    line_count: "3",
    total_value_variant_count: "2",
    minimum_total_value: "NaN",
    maximum_total_value: "1300.50",
    cursor_key: "scrap_total_conflict:abcdef0123456789abcdef0123456789",
  }));
});


Deno.test("normalized Cement duplicate invoice mapper emits a review-only hashed group", () => {
  const mapped = mapDuplicateInvoiceKeyException({
    source_record_hash: "abcdef0123456789abcdef0123456789",
    source_date: "2026-11-18",
    row_count: "2",
    raw_variant_count: "2",
    cursor_key: "cement_normalized:abcdef0123456789abcdef0123456789",
  }, "cement");
  assertEquals(mapped.source_key, "cement");
  assertEquals(mapped.reason_code, "DUPLICATE_CEMENT_INVOICE_KEY");
  assertEquals(mapped.severity, "review");
  assertEquals(mapped.row_count, 2);
  assertEquals(mapped.raw_variant_count, 2);
});

Deno.test("normalized Clinker duplicate invoice mapper emits a review-only hashed group", () => {
  const mapped = mapDuplicateInvoiceKeyException({
    source_record_hash: "abcdef0123456789abcdef0123456789",
    source_date: null,
    row_count: "3",
    raw_variant_count: "2",
    cursor_key: "clinker_normalized:abcdef0123456789abcdef0123456789",
  }, "clinker");
  assertEquals(mapped.source_key, "clinker");
  assertEquals(mapped.reason_code, "DUPLICATE_CLINKER_INVOICE_KEY");
});

Deno.test("normalized duplicate invoice mapper rejects a single raw reference", () => {
  assertThrows(() => mapDuplicateInvoiceKeyException({
    source_record_hash: "abcdef0123456789abcdef0123456789",
    source_date: null,
    row_count: "2",
    raw_variant_count: "1",
    cursor_key: "cement_normalized:abcdef0123456789abcdef0123456789",
  }, "cement"));
});


Deno.test("Cement cancellation exception distinguishes saved-line match from direct-source match", () => {
  const mapped = mapCancellationMatchException({
    source_record_hash: "abcdef0123456789abcdef0123456789",
    source_date: "2026-11-18",
    invoice_type: "COBI",
    matched_other_direct_source: false,
    matched_saved_invoice_line: true,
    cursor_key: "cement_cancel_unmatched:abcdef0123456789abcdef0123456789",
  }, "cement");
  assertEquals(mapped.source_key, "dispatch_cancellations");
  assertEquals(mapped.reason_code, "CEMENT_CANCELLATION_WITHOUT_DIRECT_INVOICE");
  assertEquals(mapped.matched_other_direct_source, false);
  assertEquals(mapped.matched_saved_invoice_line, true);
  assertEquals(mapped.severity, "review");
});

Deno.test("Clinker cancellation exception distinguishes a Cement direct-source match", () => {
  const mapped = mapCancellationMatchException({
    source_record_hash: "abcdef0123456789abcdef0123456789",
    source_date: "2026-11-18",
    invoice_type: "COBI",
    matched_other_direct_source: true,
    matched_saved_invoice_line: true,
    cursor_key: "clinker_cancel_unmatched:abcdef0123456789abcdef0123456789",
  }, "clinker");
  assertEquals(mapped.reason_code, "CLINKER_CANCELLATION_WITHOUT_DIRECT_INVOICE");
  assertEquals(mapped.matched_other_direct_source, true);
});

Deno.test("cancellation exception mapper rejects raw identifiers and invalid match flags", () => {
  assertThrows(() => mapCancellationMatchException({
    source_record_hash: "not-a-hash",
    source_date: null,
    invoice_type: "COBI",
    matched_other_direct_source: "false",
    matched_saved_invoice_line: true,
    cursor_key: "cement_cancel_unmatched:not-a-hash",
  }, "cement"));
});


Deno.test("invalid quantity mapper preserves exact decimal strings", () => {
  const mapped = mapInvalidQuantityException({
    source_key: "cement",
    source_record_hash: "abcdef0123456789abcdef0123456789",
    source_date: "2026-11-18",
    quantity: "-0.250",
    cursor_key: "invalid_qty:cement:abcdef0123456789abcdef0123456789",
  });
  assertEquals(mapped.reason_code, "INVALID_DISPATCH_QUANTITY");
  assertEquals(mapped.source_key, "cement");
  assertEquals(mapped.quantity, "-0.250");
  assertEquals(mapped.severity, "review");
});

Deno.test("invalid quantity mapper allows null quantity for a nullable source field", () => {
  const mapped = mapInvalidQuantityException({
    source_key: "cement",
    source_record_hash: "abcdef0123456789abcdef0123456789",
    source_date: "2026-11-18",
    quantity: null,
    cursor_key: "invalid_qty:cement:abcdef0123456789abcdef0123456789",
  });
  assertEquals(mapped.quantity, null);
});

Deno.test("invalid quantity mapper rejects unsupported source and malformed quantity", () => {
  assertThrows(() => mapInvalidQuantityException({
    source_key: "scrap",
    source_record_hash: "abcdef0123456789abcdef0123456789",
    source_date: null,
    quantity: "NaN",
    cursor_key: "invalid_qty:scrap:abcdef0123456789abcdef0123456789",
  }));
});


Deno.test("normalized ambiguity mapper emits hashed source-side cardinalities", () => {
  const mapped = mapAmbiguousNormalizedReferenceException({
    source_key: "cement_saved_lines",
    source_record_hash: "abcdef0123456789abcdef0123456789",
    source_date: "2026-11-18",
    left_row_count: "1",
    right_row_count: "2",
    left_raw_variant_count: "1",
    right_raw_variant_count: "2",
    cursor_key: "cement_saved_lines:abcdef0123456789abcdef0123456789",
  });
  assertEquals(mapped.reason_code, "AMBIGUOUS_NORMALIZED_INVOICE_REFERENCE");
  assertEquals(mapped.left_row_count, 1);
  assertEquals(mapped.right_raw_variant_count, 2);
  assertEquals(mapped.severity, "review");
});

Deno.test("normalized ambiguity mapper rejects raw keys and invalid source counts", () => {
  assertThrows(() => mapAmbiguousNormalizedReferenceException({
    source_key: "cement_saved_lines",
    source_record_hash: "not-a-hash",
    source_date: null,
    left_row_count: "0",
    right_row_count: "1",
    left_raw_variant_count: "0",
    right_raw_variant_count: "1",
    cursor_key: "cement_saved_lines:not-a-hash",
  }));
});
