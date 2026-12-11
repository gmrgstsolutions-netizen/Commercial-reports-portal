import test from "node:test";
import assert from "node:assert/strict";
import { validateExceptionPage, validateReconciliationSummary } from "./reconciliationContract.js";

const validSummary = () => ({
  contract_version: "v1.reconciliation.1",
  generated_at: "2026-12-10T12:00:00.000Z",
  source_snapshot: { query_version: "audit-2026-12-10-v1" },
  filters: { date_from: "2023-04-01", date_to: "2026-12-10", dataset: "all" },
  inventory: [{
    source_key: "cement", physical_source: "private.cement_dispatch_details",
    grain: "invoice", date_field: "dispatch_date", unit: "MT",
    row_count: 10, business_key_group_count: 10, blank_key_count: 0,
    duplicate_key_group_count: 0, duplicate_excess_row_count: 0,
    min_date: "2023-04-12", max_date: "2026-12-10", quantity_total: "123.450"
  }],
  overlap_summary: [], exception_counts: [], page: { limit: 100, next_cursor: null }
});

test("accepts a valid versioned summary envelope", () => {
  assert.deepEqual(validateReconciliationSummary(validSummary()), []);
});

test("rejects impossible calendar dates instead of accepting JavaScript date rollover", () => {
  const payload = validSummary();
  payload.filters.date_from = "2026-02-31";
  assert.ok(validateReconciliationSummary(payload).some(error => error.includes("date_from")));
});

test("rejects numeric quantity totals to preserve exact decimal serialization", () => {
  const payload = validSummary();
  payload.inventory[0].quantity_total = 123.45;
  assert.ok(validateReconciliationSummary(payload).some(error => error.includes("quantity_total")));
});

test("rejects Scrap quantity totals when unit is unresolved", () => {
  const payload = validSummary();
  payload.inventory[0].unit = "Item UOM unresolved";
  assert.ok(validateReconciliationSummary(payload).some(error => error.includes("UOM is unresolved")));
});

test("rejects private actor identifiers and raw payload fields", () => {
  const payload = validSummary();
  payload.inventory[0].uploaded_by = "private-user-id";
  assert.ok(validateReconciliationSummary(payload).some(error => error.includes("prohibited")));
});

test("rejects unbounded page sizes", () => {
  const payload = validSummary();
  payload.page.limit = 10000;
  assert.ok(validateReconciliationSummary(payload).some(error => error.includes("page.limit")));
});


test("rejects reversed date filters", () => {
  const payload = validSummary();
  payload.filters.date_from = "2026-12-10";
  payload.filters.date_to = "2026-11-01";
  assert.ok(validateReconciliationSummary(payload).some(error => error.includes("must not be after")));
});

test("rejects exception pages containing more rows than the declared limit", () => {
  const payload = {
    contract_version: "v1.reconciliation.1",
    rows: [
      { source_key: "cement", source_record_id: "INV-1", reason_code: "X", severity: "warning" },
      { source_key: "cement", source_record_id: "INV-2", reason_code: "X", severity: "warning" }
    ],
    page: { limit: 1, next_cursor: null }
  };
  assert.ok(validateExceptionPage(payload).some(error => error.includes("rows cannot exceed")));
});

test("rejects empty or oversized exception cursors", () => {
  const payload = {
    contract_version: "v1.reconciliation.1",
    rows: [],
    page: { limit: 10, next_cursor: " " }
  };
  assert.ok(validateExceptionPage(payload).some(error => error.includes("next_cursor")));
});

test("accepts a separately paginated exception response", () => {
  assert.deepEqual(validateExceptionPage({
    contract_version: "v1.reconciliation.1",
    rows: [{ source_key: "cement", source_record_id: "INV-1", reason_code: "BLANK_KEY", severity: "warning" }],
    page: { limit: 100, next_cursor: "opaque-cursor" }
  }), []);
});

test("rejects actor fields in exception rows", () => {
  const errors = validateExceptionPage({
    contract_version: "v1.reconciliation.1",
    rows: [{ source_key: "cement", source_record_id: "INV-1", reason_code: "X", severity: "warning", actor_id: "secret" }],
    page: { limit: 100, next_cursor: null }
  });
  assert.ok(errors.some(error => error.includes("prohibited")));
});


test("accepts normalized candidate overlap rows without merging them into raw exact matches", () => {
  const payload = validSummary();
  payload.overlap_summary = [
    {
      pass_key: "M1", status: "complete", match_mode: "raw_exact",
      left_only_count: 46, matched_one_to_one_count: 3701,
      matched_multiple_count: 0, right_only_count: 1,
      left_blank_count: 0, right_blank_count: 0
    },
    {
      pass_key: "M1", status: "complete", match_mode: "normalized_candidate",
      normalized_left_only_count: 46, normalized_right_only_count: 1,
      normalized_exact_count: 3701, normalized_candidate_one_to_one_count: 0,
      normalized_ambiguous_count: 0
    },
    { pass_key: "M7", status: "unavailable", reason_code: "SCRAP_CANCELLATION_SOURCE_NOT_PRESENT" }
  ];
  assert.deepEqual(validateReconciliationSummary(payload), []);
});

test("rejects normalized overlap rows with unsafe or missing counters", () => {
  const payload = validSummary();
  payload.overlap_summary = [{
    pass_key: "M2", status: "complete", match_mode: "normalized_candidate",
    normalized_left_only_count: 0, normalized_right_only_count: 0,
    normalized_exact_count: 9007199254740992,
    normalized_candidate_one_to_one_count: 0, normalized_ambiguous_count: 0
  }];
  assert.ok(validateReconciliationSummary(payload).some(error => error.includes("normalized_exact_count")));
});


test("accepts completed blank-reference count and pending exception families", () => {
  const payload = validSummary();
  payload.exception_counts = [
    { family: "blank_invoice_reference", status: "complete", count: 12 },
    { family: "duplicate_cement_invoice_key", status: "not_run", count: null }
  ];
  assert.deepEqual(validateReconciliationSummary(payload), []);
});

test("rejects a non-null count for an exception family that was not run", () => {
  const payload = validSummary();
  payload.exception_counts = [
    { family: "duplicate_clinker_invoice_key", status: "not_run", count: 0 }
  ];
  assert.ok(validateReconciliationSummary(payload).some(error => error.includes("count must be null")));
});

test("rejects invalid source dates in exception pages", () => {
  const payload = {
    contract_version: "v1.reconciliation.1",
    rows: [{
      source_key: "cement", source_record_id: "cement:0123456789abcdef0123456789abcdef",
      reason_code: "BLANK_INVOICE_REFERENCE", severity: "warning", source_date: "2026-02-31"
    }],
    page: { limit: 100, next_cursor: null }
  };
  assert.ok(validateExceptionPage(payload).some(error => error.includes("source_date")));
});


test("accepts Scrap duplicate group exception details with safe counters", () => {
  assert.deepEqual(validateExceptionPage({
    contract_version: "v1.reconciliation.1",
    rows: [{
      source_key: "scrap",
      source_record_id: "scrap_duplicate:0123456789abcdef0123456789abcdef",
      reason_code: "DUPLICATE_SCRAP_INVOICE_ITEM_KEY",
      severity: "warning",
      source_date: "2026-11-18",
      duplicate_count: 2,
      raw_pair_variant_count: 1
    }],
    page: { limit: 100, next_cursor: null }
  }), []);
});

test("rejects Scrap duplicate group counters that exceed the group size", () => {
  const errors = validateExceptionPage({
    contract_version: "v1.reconciliation.1",
    rows: [{
      source_key: "scrap",
      source_record_id: "scrap_duplicate:0123456789abcdef0123456789abcdef",
      reason_code: "DUPLICATE_SCRAP_INVOICE_ITEM_KEY",
      severity: "review",
      duplicate_count: 2,
      raw_pair_variant_count: 3
    }],
    page: { limit: 100, next_cursor: null }
  });
  assert.ok(errors.some(error => error.includes("cannot exceed")));
});


test("accepts Scrap invoice total conflict details with exact decimal strings", () => {
  assert.deepEqual(validateExceptionPage({
    contract_version: "v1.reconciliation.1",
    rows: [{
      source_key: "scrap",
      source_record_id: "scrap_total_conflict:0123456789abcdef0123456789abcdef",
      reason_code: "SCRAP_INVOICE_TOTAL_CONFLICT",
      severity: "review",
      source_date: "2026-11-18",
      line_count: 3,
      total_value_variant_count: 2,
      minimum_total_value: "1200.00",
      maximum_total_value: "1300.50"
    }],
    page: { limit: 100, next_cursor: null }
  }), []);
});

test("rejects invalid Scrap invoice total conflict counters and amounts", () => {
  const errors = validateExceptionPage({
    contract_version: "v1.reconciliation.1",
    rows: [{
      source_key: "scrap",
      source_record_id: "scrap_total_conflict:0123456789abcdef0123456789abcdef",
      reason_code: "SCRAP_INVOICE_TOTAL_CONFLICT",
      severity: "review",
      line_count: 2,
      total_value_variant_count: 3,
      minimum_total_value: 1200,
      maximum_total_value: "unknown"
    }],
    page: { limit: 100, next_cursor: null }
  });
  assert.ok(errors.some(error => error.includes("cannot exceed")));
  assert.ok(errors.some(error => error.includes("minimum_total_value")));
  assert.ok(errors.some(error => error.includes("maximum_total_value")));
});


test("accepts normalized Cement and Clinker duplicate invoice exception details", () => {
  assert.deepEqual(validateExceptionPage({
    contract_version: "v1.reconciliation.1",
    rows: [{
      source_key: "cement",
      source_record_id: "cement_normalized:0123456789abcdef0123456789abcdef",
      reason_code: "DUPLICATE_CEMENT_INVOICE_KEY",
      severity: "review",
      source_date: "2026-11-18",
      row_count: 2,
      raw_variant_count: 2
    }],
    page: { limit: 100, next_cursor: null }
  }), []);
});

test("rejects normalized duplicate invoice groups with invalid counters", () => {
  const errors = validateExceptionPage({
    contract_version: "v1.reconciliation.1",
    rows: [{
      source_key: "clinker",
      source_record_id: "clinker_normalized:0123456789abcdef0123456789abcdef",
      reason_code: "DUPLICATE_CLINKER_INVOICE_KEY",
      severity: "review",
      row_count: 2,
      raw_variant_count: 3
    }],
    page: { limit: 100, next_cursor: null }
  });
  assert.ok(errors.some(error => error.includes("cannot exceed")));
});


test("accepts cancellation match exception with explicit source match flags", () => {
  assert.deepEqual(validateExceptionPage({
    contract_version: "v1.reconciliation.1",
    rows: [{
      source_key: "dispatch_cancellations",
      source_record_id: "cement_cancel_unmatched:0123456789abcdef0123456789abcdef",
      reason_code: "CEMENT_CANCELLATION_WITHOUT_DIRECT_INVOICE",
      severity: "review",
      source_date: "2026-11-18",
      invoice_type: "COBI",
      matched_other_direct_source: false,
      matched_saved_invoice_line: true
    }],
    page: { limit: 100, next_cursor: null }
  }), []);
});

test("rejects non-boolean cancellation source match flags", () => {
  const errors = validateExceptionPage({
    contract_version: "v1.reconciliation.1",
    rows: [{
      source_key: "dispatch_cancellations",
      source_record_id: "clinker_cancel_unmatched:0123456789abcdef0123456789abcdef",
      reason_code: "CLINKER_CANCELLATION_WITHOUT_DIRECT_INVOICE",
      severity: "review",
      invoice_type: "COBI",
      matched_other_direct_source: "yes",
      matched_saved_invoice_line: false
    }],
    page: { limit: 100, next_cursor: null }
  });
  assert.ok(errors.some(error => error.includes("matched_other_direct_source")));
});


test("accepts invalid dispatch quantity exception with exact decimal string", () => {
  assert.deepEqual(validateExceptionPage({
    contract_version: "v1.reconciliation.1",
    rows: [{
      source_key: "cement",
      source_record_id: "invalid_qty:cement:0123456789abcdef0123456789abcdef",
      reason_code: "INVALID_DISPATCH_QUANTITY",
      severity: "review",
      source_date: "2026-11-18",
      quantity: "-0.250"
    }],
    page: { limit: 100, next_cursor: null }
  }), []);
});

test("rejects invalid dispatch quantity returned as a JavaScript number", () => {
  const errors = validateExceptionPage({
    contract_version: "v1.reconciliation.1",
    rows: [{
      source_key: "clinker",
      source_record_id: "invalid_qty:clinker:0123456789abcdef0123456789abcdef",
      reason_code: "INVALID_DISPATCH_QUANTITY",
      severity: "review",
      quantity: 0
    }],
    page: { limit: 100, next_cursor: null }
  });
  assert.ok(errors.some(error => error.includes("quantity must be a decimal string")));
});


test("accepts normalized invoice ambiguity exception with per-source cardinalities", () => {
  assert.deepEqual(validateExceptionPage({
    contract_version: "v1.reconciliation.1",
    rows: [{
      source_key: "cement_saved_lines",
      source_record_id: "cement_saved_lines:0123456789abcdef0123456789abcdef",
      reason_code: "AMBIGUOUS_NORMALIZED_INVOICE_REFERENCE",
      severity: "review",
      source_date: "2026-11-18",
      left_row_count: 1,
      right_row_count: 2,
      left_raw_variant_count: 1,
      right_raw_variant_count: 2
    }],
    page: { limit: 100, next_cursor: null }
  }), []);
});

test("rejects normalized ambiguity counts that exceed source row counts", () => {
  const errors = validateExceptionPage({
    contract_version: "v1.reconciliation.1",
    rows: [{
      source_key: "clinker_saved_lines",
      source_record_id: "clinker_saved_lines:0123456789abcdef0123456789abcdef",
      reason_code: "AMBIGUOUS_NORMALIZED_INVOICE_REFERENCE",
      severity: "review",
      left_row_count: 1,
      right_row_count: 2,
      left_raw_variant_count: 2,
      right_raw_variant_count: 1
    }],
    page: { limit: 100, next_cursor: null }
  });
  assert.ok(errors.some(error => error.includes("left_raw_variant_count cannot exceed")));
});


test("marks Scrap cancellation coverage unavailable instead of reporting zero", () => {
  const payload = validSummary();
  payload.exception_counts = [
    {
      family: "scrap_cancellation_match",
      status: "unavailable",
      count: null,
      reason_code: "SCRAP_CANCELLATION_SOURCE_NOT_PRESENT"
    }
  ];
  assert.deepEqual(validateReconciliationSummary(payload), []);
});
