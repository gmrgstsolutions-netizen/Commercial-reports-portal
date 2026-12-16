import test from "node:test";
import assert from "node:assert/strict";
import { parsePackslipTimestamp } from "./parsePackslipTimestamp.js";

test("parses day-first date/time values without locale ambiguity", () => {
  assert.equal(parsePackslipTimestamp("16/12/2026 10:00 AM"), "2026-12-16T10:00:00");
  assert.equal(parsePackslipTimestamp("16-12-2026 22:05:09"), "2026-12-16T22:05:09");
  assert.equal(parsePackslipTimestamp("01/02/2026 09:30"), "2026-02-01T09:30:00");
});

test("handles 12-hour midnight and noon correctly", () => {
  assert.equal(parsePackslipTimestamp("16/12/2026 12:00 AM"), "2026-12-16T00:00:00");
  assert.equal(parsePackslipTimestamp("16/12/2026 12:00 PM"), "2026-12-16T12:00:00");
});

test("rejects impossible dates and invalid clock values", () => {
  assert.equal(parsePackslipTimestamp("31/02/2026 10:00 AM"), "");
  assert.equal(parsePackslipTimestamp("16/12/2026 13:00 PM"), "");
  assert.equal(parsePackslipTimestamp("16/12/2026 10:60"), "");
  assert.equal(parsePackslipTimestamp(""), "");
});

test("accepts Date objects and ISO timestamps", () => {
  assert.equal(parsePackslipTimestamp(new Date(2026, 11, 16, 9, 30, 0)), "2026-12-16T09:30:00");
  assert.equal(parsePackslipTimestamp("2026-12-16T09:30:00"), "2026-12-16T09:30:00");
});
