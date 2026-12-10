export const DIAGNOSTICS_CONTRACT_VERSION = "v1.reconciliation.1";
export const MAX_BODY_BYTES = 16 * 1024;
export const MAX_PAGE_SIZE = 500;
export const MAX_CURSOR_LENGTH = 4096;

export const DATASETS = Object.freeze([
  "all",
  "cement",
  "saved_invoice_lines",
  "saved_allocations",
  "clinker",
  "scrap",
  "dispatch_cancellations"
]);

export const EXCEPTION_FAMILIES = Object.freeze([
  "blank_invoice_reference",
  "duplicate_cement_invoice_key",
  "duplicate_clinker_invoice_key",
  "duplicate_scrap_invoice_item_key",
  "scrap_invoice_total_conflict",
  "cement_saved_line_overlap",
  "clinker_saved_line_overlap",
  "cement_cancellation_match",
  "clinker_cancellation_match",
  "scrap_cancellation_match",
  "missing_canonical_date",
  "invalid_quantity",
  "ambiguous_normalized_invoice_reference"
]);

const isObject = value => value !== null && typeof value === "object" && !Array.isArray(value);

export function isActiveAdminProfile(profile) {
  return isObject(profile) && profile.role === "admin" && profile.is_active === true;
}

export function isCalendarDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
}

function validPartition(from, to) {
  if (!isCalendarDate(from) || !isCalendarDate(to) || from > to) return false;
  // First release accepts a single calendar-month partition only.
  return from.slice(0, 7) === to.slice(0, 7);
}

function hasOnlyKeys(value, allowed) {
  return Object.keys(value).every(key => allowed.includes(key));
}

export function validateSummaryRequest(body) {
  if (!isObject(body)) return { ok: false, code: "INVALID_BODY" };
  if (!hasOnlyKeys(body, ["contract_version", "date_from", "date_to", "dataset"])) {
    return { ok: false, code: "UNKNOWN_FIELD" };
  }
  if (body.contract_version !== DIAGNOSTICS_CONTRACT_VERSION) return { ok: false, code: "UNSUPPORTED_CONTRACT" };
  if (!validPartition(body.date_from, body.date_to)) return { ok: false, code: "INVALID_PARTITION" };
  if (!DATASETS.includes(body.dataset)) return { ok: false, code: "INVALID_DATASET" };
  return { ok: true, value: { contract_version: body.contract_version, date_from: body.date_from, date_to: body.date_to, dataset: body.dataset } };
}

export function validateExceptionPageRequest(body) {
  if (!isObject(body)) return { ok: false, code: "INVALID_BODY" };
  if (!hasOnlyKeys(body, ["contract_version", "exception_family", "date_from", "date_to", "limit", "cursor"])) {
    return { ok: false, code: "UNKNOWN_FIELD" };
  }
  if (body.contract_version !== DIAGNOSTICS_CONTRACT_VERSION) return { ok: false, code: "UNSUPPORTED_CONTRACT" };
  if (!EXCEPTION_FAMILIES.includes(body.exception_family)) return { ok: false, code: "INVALID_EXCEPTION_FAMILY" };
  if (!validPartition(body.date_from, body.date_to)) return { ok: false, code: "INVALID_PARTITION" };
  if (!Number.isSafeInteger(body.limit) || body.limit < 1 || body.limit > MAX_PAGE_SIZE) return { ok: false, code: "INVALID_PAGE_LIMIT" };
  if (body.cursor !== null && (typeof body.cursor !== "string" || !body.cursor.trim() || body.cursor.length > MAX_CURSOR_LENGTH)) {
    return { ok: false, code: "INVALID_CURSOR" };
  }
  return { ok: true, value: { contract_version: body.contract_version, exception_family: body.exception_family, date_from: body.date_from, date_to: body.date_to, limit: body.limit, cursor: body.cursor } };
}
