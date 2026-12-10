import { assertEquals, assertThrows } from "jsr:@std/assert@1.0.10";
import { mapBlankReferenceException, mapScrapDuplicateException } from "./exception-queries.ts";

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
