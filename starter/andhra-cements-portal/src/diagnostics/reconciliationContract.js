export const RECONCILIATION_CONTRACT_VERSION = "v1.reconciliation.1";
export const MAX_DIAGNOSTIC_PAGE_SIZE = 500;

const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);
const isNonNegativeInteger = value => Number.isSafeInteger(value) && value >= 0;
const isIsoDate = value => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
};
const isIsoTimestamp = value => typeof value === "string" && !Number.isNaN(Date.parse(value)) && /T/.test(value);
const isNullableDate = value => value === null || isIsoDate(value);
const isNullableDecimalString = value => value === null || (typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value));

function containsForbiddenFields(value) {
  if (Array.isArray(value)) return value.some(containsForbiddenFields);
  if (!isObject(value)) return false;
  return Object.entries(value).some(([key, nested]) =>
    /^(uploaded_by|actor_id|user_id|raw_payload|payload_json)$/i.test(key) ||
    containsForbiddenFields(nested)
  );
}

/** Validate the summary envelope before the UI is allowed to render it. */
export function validateReconciliationSummary(value) {
  const errors = [];
  if (!isObject(value)) return ["Response must be an object."];
  if (value.contract_version !== RECONCILIATION_CONTRACT_VERSION) errors.push("Unsupported contract_version.");
  if (!isIsoTimestamp(value.generated_at)) errors.push("generated_at must be an ISO timestamp.");
  if (!isObject(value.filters)) errors.push("filters must be an object.");
  else {
    for (const key of ["date_from", "date_to"]) {
      if (value.filters[key] !== null && value.filters[key] !== undefined && !isIsoDate(value.filters[key])) errors.push(`filters.${key} must be an ISO date or null.`);
    }
    if (value.filters.dataset !== undefined && typeof value.filters.dataset !== "string") errors.push("filters.dataset must be a string.");
    if (isIsoDate(value.filters.date_from) && isIsoDate(value.filters.date_to) && value.filters.date_from > value.filters.date_to) errors.push("filters.date_from must not be after filters.date_to.");
  }
  if (!isObject(value.source_snapshot)) errors.push("source_snapshot must be an object.");
  else {
    if (typeof value.source_snapshot.query_version !== "string" || !value.source_snapshot.query_version.trim()) errors.push("source_snapshot.query_version is required.");
  }
  if (!Array.isArray(value.inventory)) errors.push("inventory must be an array.");
  else value.inventory.forEach((row, index) => {
    const prefix = `inventory[${index}]`;
    if (!isObject(row)) { errors.push(`${prefix} must be an object.`); return; }
    for (const key of ["source_key", "physical_source", "grain", "date_field", "unit"]) {
      if (typeof row[key] !== "string" || !row[key].trim()) errors.push(`${prefix}.${key} is required.`);
    }
    for (const key of ["row_count", "business_key_group_count", "blank_key_count", "duplicate_key_group_count", "duplicate_excess_row_count"]) {
      if (!isNonNegativeInteger(row[key])) errors.push(`${prefix}.${key} must be a non-negative integer.`);
    }
    if (!isNullableDate(row.min_date) || !isNullableDate(row.max_date)) errors.push(`${prefix} min_date/max_date must be ISO dates or null.`);
    if (!isNullableDecimalString(row.quantity_total)) errors.push(`${prefix}.quantity_total must be a decimal string or null.`);
    if (row.unit === "Item UOM unresolved" && row.quantity_total !== null) errors.push(`${prefix} cannot total quantity while its UOM is unresolved.`);
  });
  if (!Array.isArray(value.overlap_summary)) errors.push("overlap_summary must be an array.");
  else value.overlap_summary.forEach((row, index) => {
    const prefix = `overlap_summary[${index}]`;
    if (!isObject(row)) { errors.push(`${prefix} must be an object.`); return; }
    if (!/^M[1-7]$/.test(row.pass_key)) errors.push(`${prefix}.pass_key is invalid.`);
    if (!["complete", "not_run", "unavailable"].includes(row.status)) errors.push(`${prefix}.status is invalid.`);
    if (row.status !== "complete") return;
    if (!["raw_exact", "normalized_candidate"].includes(row.match_mode)) errors.push(`${prefix}.match_mode is invalid.`);
    const countKeys = row.match_mode === "raw_exact"
      ? ["left_only_count", "matched_one_to_one_count", "matched_multiple_count", "right_only_count", "left_blank_count", "right_blank_count"]
      : ["normalized_left_only_count", "normalized_right_only_count", "normalized_exact_count", "normalized_candidate_one_to_one_count", "normalized_ambiguous_count"];
    for (const key of countKeys) if (!isNonNegativeInteger(row[key])) errors.push(`${prefix}.${key} must be a non-negative integer.`);
  });
  if (!Array.isArray(value.exception_counts)) errors.push("exception_counts must be an array.");
  else value.exception_counts.forEach((row, index) => {
    const prefix = `exception_counts[${index}]`;
    if (!isObject(row)) { errors.push(`${prefix} must be an object.`); return; }
    if (typeof row.family !== "string" || !row.family.trim()) errors.push(`${prefix}.family is required.`);
    if (!["complete", "not_run", "unavailable"].includes(row.status)) errors.push(`${prefix}.status is invalid.`);
    if (row.status === "complete" && !isNonNegativeInteger(row.count)) errors.push(`${prefix}.count must be a non-negative integer when complete.`);
    if (row.status !== "complete" && row.count !== null) errors.push(`${prefix}.count must be null when not complete.`);
  });
  if (!isObject(value.page)) errors.push("page must be an object.");
  else {
    if (!Number.isSafeInteger(value.page.limit) || value.page.limit < 1 || value.page.limit > MAX_DIAGNOSTIC_PAGE_SIZE) errors.push(`page.limit must be between 1 and ${MAX_DIAGNOSTIC_PAGE_SIZE}.`);
    if (value.page.next_cursor !== null && (typeof value.page.next_cursor !== "string" || !value.page.next_cursor.trim() || value.page.next_cursor.length > 4096)) errors.push("page.next_cursor must be a non-empty bounded string or null.");
  }
  if (containsForbiddenFields(value)) errors.push("Response contains a prohibited private actor or raw-payload field.");
  return errors;
}

/** Validate a separately paged exception response; summary endpoints must not embed exception rows. */
export function validateExceptionPage(value) {
  const errors = [];
  if (!isObject(value)) return ["Exception response must be an object."];
  if (value.contract_version !== RECONCILIATION_CONTRACT_VERSION) errors.push("Unsupported contract_version.");
  if (!Array.isArray(value.rows)) errors.push("rows must be an array.");
  else value.rows.forEach((row, index) => {
    if (!isObject(row)) errors.push(`rows[${index}] must be an object.`);
    else {
      for (const key of ["source_key", "source_record_id", "reason_code", "severity"]) {
        if (typeof row[key] !== "string" || !row[key].trim()) errors.push(`rows[${index}].${key} is required.`);
      }
      if (row.source_date !== undefined && row.source_date !== null && !isIsoDate(row.source_date)) errors.push(`rows[${index}].source_date must be an ISO date or null.`);
      if (row.duplicate_count !== undefined && (!isNonNegativeInteger(row.duplicate_count) || row.duplicate_count < 2)) errors.push(`rows[${index}].duplicate_count must be an integer of at least 2.`);
      if (row.raw_pair_variant_count !== undefined && (!isNonNegativeInteger(row.raw_pair_variant_count) || row.raw_pair_variant_count < 1)) errors.push(`rows[${index}].raw_pair_variant_count must be a positive integer.`);
      if (row.duplicate_count !== undefined && row.raw_pair_variant_count !== undefined && row.raw_pair_variant_count > row.duplicate_count) errors.push(`rows[${index}].raw_pair_variant_count cannot exceed duplicate_count.`);
      if (row.line_count !== undefined && (!isNonNegativeInteger(row.line_count) || row.line_count < 2)) errors.push(`rows[${index}].line_count must be an integer of at least 2.`);
      if (row.total_value_variant_count !== undefined && (!isNonNegativeInteger(row.total_value_variant_count) || row.total_value_variant_count < 2)) errors.push(`rows[${index}].total_value_variant_count must be an integer of at least 2.`);
      if (row.line_count !== undefined && row.total_value_variant_count !== undefined && row.total_value_variant_count > row.line_count) errors.push(`rows[${index}].total_value_variant_count cannot exceed line_count.`);
      if (row.row_count !== undefined && (!isNonNegativeInteger(row.row_count) || row.row_count < 2)) errors.push(`rows[${index}].row_count must be an integer of at least 2.`);
      if (row.raw_variant_count !== undefined && (!isNonNegativeInteger(row.raw_variant_count) || row.raw_variant_count < 2)) errors.push(`rows[${index}].raw_variant_count must be an integer of at least 2.`);
      if (row.row_count !== undefined && row.raw_variant_count !== undefined && row.raw_variant_count > row.row_count) errors.push(`rows[${index}].raw_variant_count cannot exceed row_count.`);
            if (row.minimum_total_value !== undefined && !isNullableDecimalString(row.minimum_total_value)) errors.push(`rows[${index}].minimum_total_value must be a decimal string.`);
      if (row.maximum_total_value !== undefined && !isNullableDecimalString(row.maximum_total_value)) errors.push(`rows[${index}].maximum_total_value must be a decimal string.`);
      if (row.invoice_type !== undefined && (typeof row.invoice_type !== "string" || !row.invoice_type.trim())) errors.push(`rows[${index}].invoice_type must be a non-empty string.`);
      if (row.matched_other_direct_source !== undefined && typeof row.matched_other_direct_source !== "boolean") errors.push(`rows[${index}].matched_other_direct_source must be boolean.`);
      if (row.matched_saved_invoice_line !== undefined && typeof row.matched_saved_invoice_line !== "boolean") errors.push(`rows[${index}].matched_saved_invoice_line must be boolean.`);
      if (row.quantity !== undefined && !isNullableDecimalString(row.quantity)) errors.push(`rows[${index}].quantity must be a decimal string or null.`);
      for (const key of ["left_row_count", "right_row_count", "left_raw_variant_count", "right_raw_variant_count"]) {
        if (row[key] !== undefined && (!isNonNegativeInteger(row[key]) || row[key] < 1)) errors.push(`rows[${index}].${key} must be a positive integer.`);
      }
      if (row.left_raw_variant_count !== undefined && row.left_row_count !== undefined && row.left_raw_variant_count > row.left_row_count) errors.push(`rows[${index}].left_raw_variant_count cannot exceed left_row_count.`);
      if (row.right_raw_variant_count !== undefined && row.right_row_count !== undefined && row.right_raw_variant_count > row.right_row_count) errors.push(`rows[${index}].right_raw_variant_count cannot exceed right_row_count.`);
    }
  });
  if (!isObject(value.page) || !Number.isSafeInteger(value.page.limit) || value.page.limit < 1 || value.page.limit > MAX_DIAGNOSTIC_PAGE_SIZE) errors.push("page.limit is invalid.");
  else {
    if (value.rows.length > value.page.limit) errors.push("rows cannot exceed page.limit.");
    if (value.page.next_cursor !== null && (typeof value.page.next_cursor !== "string" || !value.page.next_cursor.trim() || value.page.next_cursor.length > 4096)) errors.push("page.next_cursor must be a non-empty bounded string or null.");
  }
  if (containsForbiddenFields(value)) errors.push("Response contains a prohibited private actor or raw-payload field.");
  return errors;
}
