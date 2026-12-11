import { withSupabase } from "npm:@supabase/server@1.10.0";
import { validateSummaryRequest } from "../_shared/request-contract.js";
import { isResponse, preflight, readJsonBody, requireActiveAdmin, response } from "../_shared/diagnostics-auth.ts";
import { loadMonthlyInventory, loadMonthlyOverlaps } from "../_shared/read-only-inventory.ts";
import { loadBlankReferenceExceptionCount, loadScrapDuplicateExceptionCount, loadScrapInvoiceTotalConflictCount, loadDuplicateInvoiceKeyCount, loadCancellationMatchCount, loadInvalidQuantityCount, loadAmbiguousNormalizedReferenceCount } from "../_shared/exception-queries.ts";
import { loadUndatedCanonicalDateCounts } from "../_shared/undated-date-queries.ts";

const EXCEPTION_FAMILIES = [
  "blank_invoice_reference", "duplicate_cement_invoice_key", "duplicate_clinker_invoice_key",
  "duplicate_scrap_invoice_item_key", "scrap_invoice_total_conflict", "cement_saved_line_overlap",
  "clinker_saved_line_overlap", "cement_cancellation_match", "clinker_cancellation_match",
  "scrap_cancellation_match", "missing_canonical_date", "invalid_quantity",
  "ambiguous_normalized_invoice_reference"
];

Deno.serve(withSupabase({ auth: "user" }, async (req: Request, ctx) => {
  if (req.method === "OPTIONS") return preflight(req);
  if (req.method !== "POST") return response(req, 405, { error: { code: "METHOD_NOT_ALLOWED", message: "Use POST." } });

  const origin = req.headers.get("Origin");
  if (origin) {
    const check = preflight(new Request(req.url, { method: "OPTIONS", headers: req.headers }));
    if (check.status !== 204) return check;
  }

  const auth = await requireActiveAdmin(req, ctx);
  if (isResponse(auth)) return auth;

  const body = await readJsonBody(req);
  if (isResponse(body)) return body;
  const validation = validateSummaryRequest(body);
  if (!validation.ok || !("value" in validation)) return response(req, 400, { error: { code: validation.code, message: "The diagnostics filters are invalid.", request_id: auth.requestId } });
  const filters = validation.value!;

  try {
    const inventory = await loadMonthlyInventory(filters);
    const overlaps = await loadMonthlyOverlaps(filters);
    const blankReferenceCount = await loadBlankReferenceExceptionCount(filters.date_from, filters.date_to, filters.dataset);
    const scrapDuplicateCount = await loadScrapDuplicateExceptionCount(filters.date_from, filters.date_to, filters.dataset);
    const scrapTotalConflictCount = await loadScrapInvoiceTotalConflictCount(filters.date_from, filters.date_to, filters.dataset);
    const cementDuplicateCount = await loadDuplicateInvoiceKeyCount(filters.date_from, filters.date_to, filters.dataset, "cement");
    const clinkerDuplicateCount = await loadDuplicateInvoiceKeyCount(filters.date_from, filters.date_to, filters.dataset, "clinker");
    const cementCancellationCount = await loadCancellationMatchCount(filters.date_from, filters.date_to, filters.dataset, "cement");
    const clinkerCancellationCount = await loadCancellationMatchCount(filters.date_from, filters.date_to, filters.dataset, "clinker");
    const invalidQuantityCount = await loadInvalidQuantityCount(filters.date_from, filters.date_to, filters.dataset);
    const ambiguousNormalizedReferenceCount = await loadAmbiguousNormalizedReferenceCount(filters.date_from, filters.date_to, filters.dataset);
    const undatedSourceCounts = await loadUndatedCanonicalDateCounts(filters.dataset);
    const undatedCountsComplete = undatedSourceCounts.every((entry) => entry.status === "complete" || entry.status === "not_run") &&
      undatedSourceCounts.some((entry) => entry.status === "complete");
    const undatedTotal = undatedCountsComplete
      ? undatedSourceCounts.reduce((sum, entry) => sum + (entry.count ?? 0), 0)
      : null;
    return response(req, 200, {
      contract_version: "v1.reconciliation.1",
      generated_at: new Date().toISOString(),
      source_snapshot: {
        query_version: "v1-monthly-reconciliation-2026-12-10.15",
        snapshot_consistency: "best_effort_across_twelve_read_only_transactions",
        completeness: filters.dataset === "all"
          ? "inventory_raw_exact_normalized_and_partial_exception_counts"
          : filters.dataset === "saved_allocations"
            ? "inventory_only"
            : "inventory_and_partial_exception_counts",
        complete: false
      },
      filters: {
        date_from: filters.date_from,
        date_to: filters.date_to,
        dataset: filters.dataset
      },
      inventory,
      undated_source_counts: undatedSourceCounts,
      undated_scope: "all_history_null_canonical_date_rows_excluded_from_monthly_partitions",
      overlap_summary: overlaps,
      exception_counts: EXCEPTION_FAMILIES.map(family => {
        if (family === "blank_invoice_reference") {
          return blankReferenceCount === null
            ? { family, status: "not_run", count: null }
            : { family, status: "complete", count: blankReferenceCount };
        }
        if (family === "duplicate_scrap_invoice_item_key") {
          return scrapDuplicateCount === null
            ? { family, status: "not_run", count: null }
            : { family, status: "complete", count: scrapDuplicateCount };
        }
        if (family === "scrap_invoice_total_conflict") {
          return scrapTotalConflictCount === null
            ? { family, status: "not_run", count: null }
            : { family, status: "complete", count: scrapTotalConflictCount };
        }
        if (family === "duplicate_cement_invoice_key") {
          return cementDuplicateCount === null
            ? { family, status: "not_run", count: null }
            : { family, status: "complete", count: cementDuplicateCount };
        }
        if (family === "duplicate_clinker_invoice_key") {
          return clinkerDuplicateCount === null
            ? { family, status: "not_run", count: null }
            : { family, status: "complete", count: clinkerDuplicateCount };
        }
        if (family === "cement_cancellation_match") {
          return cementCancellationCount === null
            ? { family, status: "not_run", count: null }
            : { family, status: "complete", count: cementCancellationCount };
        }
        if (family === "clinker_cancellation_match") {
          return clinkerCancellationCount === null
            ? { family, status: "not_run", count: null }
            : { family, status: "complete", count: clinkerCancellationCount };
        }
        if (family === "scrap_cancellation_match") {
          return { family, status: "unavailable", count: null, reason_code: "SCRAP_CANCELLATION_SOURCE_NOT_PRESENT" };
        }
        if (family === "missing_canonical_date") {
          return undatedTotal === null
            ? { family, status: "not_run", count: null }
            : { family, status: "complete", count: undatedTotal };
        }
        if (family === "invalid_quantity") {
          return invalidQuantityCount === null
            ? { family, status: "not_run", count: null }
            : { family, status: "complete", count: invalidQuantityCount };
        }
        if (family === "ambiguous_normalized_invoice_reference") {
          return ambiguousNormalizedReferenceCount === null
            ? { family, status: "not_run", count: null }
            : { family, status: "complete", count: ambiguousNormalizedReferenceCount };
        }
        return { family, status: "not_run", count: null };
      }),
      page: { limit: 100, next_cursor: null }
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown";
    const isTimeout = /timeout|57014|canceling statement/i.test(message);
    console.error("Diagnostics inventory query failed", {
      requestId: auth.requestId,
      code: isTimeout ? "QUERY_TIMEOUT" : "QUERY_FAILED"
    });
    return response(req, isTimeout ? 504 : 503, {
      error: {
        code: isTimeout ? "PARTITION_INCOMPLETE" : "DIAGNOSTICS_QUERY_UNAVAILABLE",
        message: "The requested inventory partition could not be completed.",
        request_id: auth.requestId
      }
    });
  }
}));
