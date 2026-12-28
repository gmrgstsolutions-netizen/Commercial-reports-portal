import test from "node:test";
import assert from "node:assert/strict";
import { subtractStoppages } from "../src/packingPlantStoppageUtils.js";

test("preserves gaps when there are no manual stoppages", () => {
  assert.deepEqual(subtractStoppages([{ start: 0, end: 60 }], []), [{ start: 0, end: 60 }]);
});

test("splits a gap around a manual stoppage", () => {
  assert.deepEqual(
    subtractStoppages([{ start: 0, end: 60 }], [{ start_minute: 10, end_minute: 20 }]),
    [{ start: 0, end: 10 }, { start: 20, end: 60 }]
  );
});

test("subtracts multiple overlapping manual stoppages without duplicating time", () => {
  assert.deepEqual(
    subtractStoppages([{ start: 0, end: 100 }], [
      { start_minute: 20, end_minute: 40 },
      { start_minute: 30, end_minute: 60 },
      { start_minute: 80, end_minute: 90 }
    ]),
    [{ start: 0, end: 20 }, { start: 60, end: 80 }, { start: 90, end: 100 }]
  );
});

test("ignores invalid or non-overlapping stoppages", () => {
  assert.deepEqual(
    subtractStoppages([{ start: 15, end: 30 }], [
      { start_minute: 30, end_minute: 40 },
      { start_minute: 20, end_minute: 20 },
      { start_minute: "bad", end_minute: 25 }
    ]),
    [{ start: 15, end: 30 }]
  );
});

test("clips stoppages that extend beyond a gap", () => {
  assert.deepEqual(
    subtractStoppages([{ start: 10, end: 30 }], [{ start_minute: 0, end_minute: 15 }]),
    [{ start: 15, end: 30 }]
  );
});
