import test from "node:test";
import assert from "node:assert/strict";
import { toISODate } from "./isoDate.js";

test("accepts valid ISO and day-month-year dates", () => {
  assert.equal(toISODate("2026-12-16"), "2026-12-16");
  assert.equal(toISODate("16/12/2026"), "2026-12-16");
  assert.equal(toISODate("16-12-2026"), "2026-12-16");
  assert.equal(toISODate("2026-12-16T09:30:00"), "2026-12-16");
  assert.equal(toISODate("2026/12/16"), "2026-12-16");
});

test("rejects impossible calendar dates without JavaScript rollover", () => {
  assert.equal(toISODate("31/02/2026"), "");
  assert.equal(toISODate("2026-02-31"), "");
  assert.equal(toISODate("29/02/2025"), "");
});

test("accepts leap day only in leap years", () => {
  assert.equal(toISODate("29/02/2024"), "2024-02-29");
  assert.equal(toISODate("2023-02-29"), "");
});

test("converts Excel serial dates and Date values", () => {
  assert.equal(toISODate(46357), "2026-12-01");
  assert.equal(toISODate(new Date(2026, 11, 16)), "2026-12-16");
});

test("rejects blank and unsupported values", () => {
  assert.equal(toISODate(""), "");
  assert.equal(toISODate(null), "");
  assert.equal(toISODate("not a date"), "");
});
