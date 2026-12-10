import { assertEquals, assertThrows } from "jsr:@std/assert@1.0.10";
import { mapInventoryRow } from "./read-only-inventory.ts";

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
