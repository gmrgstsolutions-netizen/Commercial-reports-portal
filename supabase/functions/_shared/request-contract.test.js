import test from "node:test";
import assert from "node:assert/strict";
import {
  validateSummaryRequest,
  validateExceptionPageRequest,
  isCalendarDate,
  isActiveAdminProfile,
  MAX_PAGE_SIZE
} from "./request-contract.js";

const summary = () => ({
  contract_version: "v1.reconciliation.1",
  date_from: "2026-11-01",
  date_to: "2026-11-30",
  dataset: "all"
});

const exceptionPage = () => ({
  contract_version: "v1.reconciliation.1",
  exception_family: "cement_saved_line_overlap",
  date_from: "2026-11-01",
  date_to: "2026-11-30",
  limit: 100,
  cursor: null
});

test("accepts a valid single-month summary request", () => {
  assert.equal(validateSummaryRequest(summary()).ok, true);
});

test("rejects impossible calendar dates", () => {
  assert.equal(isCalendarDate("2026-02-31"), false);
  assert.equal(validateSummaryRequest({ ...summary(), date_to: "2026-11-31" }).code, "INVALID_PARTITION");
});

test("rejects a range spanning calendar months", () => {
  assert.equal(validateSummaryRequest({ ...summary(), date_from: "2026-10-31" }).code, "INVALID_PARTITION");
});

test("rejects reversed dates", () => {
  assert.equal(validateSummaryRequest({ ...summary(), date_from: "2026-11-30", date_to: "2026-11-01" }).code, "INVALID_PARTITION");
});

test("rejects unknown dataset and arbitrary extra fields", () => {
  assert.equal(validateSummaryRequest({ ...summary(), dataset: "private.profiles" }).code, "INVALID_DATASET");
  assert.equal(validateSummaryRequest({ ...summary(), user_id: "caller-controlled" }).code, "UNKNOWN_FIELD");
});

test("accepts a valid exception page request", () => {
  assert.equal(validateExceptionPageRequest(exceptionPage()).ok, true);
});

test("accepts the all-history missing canonical-date exception family", () => {
  assert.equal(validateExceptionPageRequest({
    ...exceptionPage(),
    exception_family: "missing_canonical_date"
  }).ok, true);
});

test("rejects unknown exception families", () => {
  assert.equal(validateExceptionPageRequest({ ...exceptionPage(), exception_family: "arbitrary_sql" }).code, "INVALID_EXCEPTION_FAMILY");
});

test("enforces page bounds", () => {
  assert.equal(validateExceptionPageRequest({ ...exceptionPage(), limit: 0 }).code, "INVALID_PAGE_LIMIT");
  assert.equal(validateExceptionPageRequest({ ...exceptionPage(), limit: MAX_PAGE_SIZE + 1 }).code, "INVALID_PAGE_LIMIT");
});

test("rejects empty and oversized cursors", () => {
  assert.equal(validateExceptionPageRequest({ ...exceptionPage(), cursor: " " }).code, "INVALID_CURSOR");
  assert.equal(validateExceptionPageRequest({ ...exceptionPage(), cursor: "x".repeat(4097) }).code, "INVALID_CURSOR");
});

test("rejects caller-supplied identity and role fields", () => {
  assert.equal(validateExceptionPageRequest({ ...exceptionPage(), role: "admin" }).code, "UNKNOWN_FIELD");
  assert.equal(validateExceptionPageRequest({ ...exceptionPage(), user_id: "other-user" }).code, "UNKNOWN_FIELD");
});

test("authorizes only a current active administrator profile", () => {
  assert.equal(isActiveAdminProfile({ role: "admin", is_active: true }), true);
  assert.equal(isActiveAdminProfile({ role: "admin", is_active: false }), false);
  assert.equal(isActiveAdminProfile({ role: "uploader", is_active: true }), false);
  assert.equal(isActiveAdminProfile({ role: "viewer", is_active: true }), false);
  assert.equal(isActiveAdminProfile(null), false);
});
