import { assertEquals, assertThrows } from "jsr:@std/assert@1.0.10";
import { loadMonthlyOverlaps, mapInventoryRow, mapNormalizedOverlapRow, mapOverlapRow } from "./read-only-inventory.ts";

const spec = {
  source_key: "scrap",
  physical_source: "private.scrap_sales",
  grain: "invoice item line",
  date_field: "invoice_date",
  unit: "Item UOM unresolved",
};

Deno.test("inventory mapper keeps unresolved scrap quantity null", () => {
  const mapped = mapInventoryRow({
    row_count: "9",
    business_key_group_count: "5",
    blank_key_count: "0",
    duplicate_key_group_count: "4",
    duplicate_excess_row_count: "4",
    min_date: "2026-11-13",
    max_date: "2026-11-18",
    quantity_total: "123.45",
  }, spec);
  assertEquals(mapped.row_count, 9);
  assertEquals(mapped.business_key_group_count, 5);
  assertEquals(mapped.duplicate_key_group_count, 4);
  assertEquals(mapped.duplicate_excess_row_count, 4);
  assertEquals(mapped.quantity_total, null);
});

Deno.test("inventory mapper rejects unsafe counts", () => {
  assertThrows(() => mapInventoryRow({
    row_count: "9007199254740992",
    business_key_group_count: "0",
    blank_key_count: "0",
    duplicate_key_group_count: "0",
    duplicate_excess_row_count: "0",
    min_date: null,
    max_date: null,
    quantity_total: null,
  }, spec));
});

Deno.test("overlap mapper preserves raw-exact buckets as safe counts", () => {
  const mapped = mapOverlapRow("M1", {
    left_only_count: "46",
    matched_one_to_one_count: "3701",
    matched_multiple_count: "0",
    right_only_count: "1",
    left_blank_count: "0",
    right_blank_count: "0",
  });
  assertEquals(mapped.pass_key, "M1");
  assertEquals(mapped.match_mode, "raw_exact");
  assertEquals(mapped.left_only_count, 46);
  assertEquals(mapped.matched_one_to_one_count, 3701);
  assertEquals(mapped.right_only_count, 1);
});

Deno.test("single-dataset requests do not run cross-source overlap passes", async () => {
  const rows = await loadMonthlyOverlaps({
    date_from: "2026-11-01",
    date_to: "2026-11-30",
    dataset: "cement",
  });
  assertEquals(rows[0].status, "not_run");
  assertEquals(rows[6].status, "unavailable");
  assertEquals((rows[6] as { reason_code?: string }).reason_code, "SCRAP_CANCELLATION_SOURCE_NOT_PRESENT");
});


Deno.test("normalized overlap mapper keeps formatting candidates separate from exact matches", () => {
  const mapped = mapNormalizedOverlapRow("M1", {
    normalized_left_only_count: "46",
    normalized_right_only_count: "1",
    normalized_exact_count: "3701",
    normalized_candidate_one_to_one_count: "3",
    normalized_ambiguous_count: "2",
  });
  assertEquals(mapped.match_mode, "normalized_candidate");
  assertEquals(mapped.normalized_exact_count, 3701);
  assertEquals(mapped.normalized_candidate_one_to_one_count, 3);
  assertEquals(mapped.normalized_ambiguous_count, 2);
});

Deno.test("normalized overlap mapper rejects unsafe counts", () => {
  assertThrows(() => mapNormalizedOverlapRow("M2", {
    normalized_left_only_count: "0",
    normalized_right_only_count: "0",
    normalized_exact_count: "9007199254740992",
    normalized_candidate_one_to_one_count: "0",
    normalized_ambiguous_count: "0",
  }));
});
