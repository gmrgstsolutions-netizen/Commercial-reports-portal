import { withSupabase } from "npm:@supabase/server@1.10.0";
import { validateExceptionPageRequest } from "../_shared/request-contract.js";
import { decodeCursor, encodeCursor } from "../_shared/cursor-crypto.ts";
import { loadBlankReferenceExceptionPage, loadScrapDuplicateExceptionPage, loadScrapInvoiceTotalConflictPage, loadDuplicateInvoiceKeyPage, loadCancellationMatchPage, loadInvalidQuantityPage, loadAmbiguousNormalizedReferencePage } from "../_shared/exception-queries.ts";
import { loadUndatedCanonicalDateExceptionPage } from "../_shared/undated-date-queries.ts";
import type { DuplicateInvoiceKeyFilters, CancellationMatchFilters, InvalidQuantityFilters, AmbiguousNormalizedReferenceFilters } from "../_shared/exception-queries.ts";
import { isResponse, preflight, readJsonBody, requireActiveAdmin, response } from "../_shared/diagnostics-auth.ts";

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
  const validation = validateExceptionPageRequest(body);
  if (!validation.ok || !("value" in validation)) return response(req, 400, { error: { code: validation.code, message: "The exception-page filters are invalid.", request_id: auth.requestId } });
  const page = validation.value!;

  const queryVersion = "v1-exception-page-2026-12-11.12";
  const loadPage = page.exception_family === "blank_invoice_reference"
    ? loadBlankReferenceExceptionPage
    : page.exception_family === "duplicate_scrap_invoice_item_key"
      ? loadScrapDuplicateExceptionPage
      : page.exception_family === "scrap_invoice_total_conflict"
        ? loadScrapInvoiceTotalConflictPage
        : page.exception_family === "duplicate_cement_invoice_key"
          ? (filters: Omit<DuplicateInvoiceKeyFilters, "source">) => loadDuplicateInvoiceKeyPage({ ...filters, source: "cement" })
          : page.exception_family === "duplicate_clinker_invoice_key"
            ? (filters: Omit<DuplicateInvoiceKeyFilters, "source">) => loadDuplicateInvoiceKeyPage({ ...filters, source: "clinker" })
            : page.exception_family === "cement_cancellation_match"
              ? (filters: Omit<CancellationMatchFilters, "source">) => loadCancellationMatchPage({ ...filters, source: "cement" })
              : page.exception_family === "clinker_cancellation_match"
                ? (filters: Omit<CancellationMatchFilters, "source">) => loadCancellationMatchPage({ ...filters, source: "clinker" })
                : page.exception_family === "invalid_quantity"
                  ? (filters: Omit<InvalidQuantityFilters, "dataset">) => loadInvalidQuantityPage({ ...filters, dataset: "all" })
                  : page.exception_family === "ambiguous_normalized_invoice_reference"
                    ? (filters: AmbiguousNormalizedReferenceFilters) => loadAmbiguousNormalizedReferencePage(filters)
                    : page.exception_family === "missing_canonical_date"
                      ? (filters: { limit: number; last_key: string | null }) => loadUndatedCanonicalDateExceptionPage(filters)
                      : null;
  if (!loadPage) {
    return response(req, 503, { error: { code: "DIAGNOSTICS_QUERY_NOT_READY", message: "This diagnostics exception family is not enabled yet.", request_id: auth.requestId } });
  }

  const cursorSecret = Deno.env.get("DIAGNOSTICS_CURSOR_ENCRYPTION_SECRET") ?? "";
  if (!cursorSecret) {
    return response(req, 503, { error: { code: "CURSOR_SERVICE_NOT_CONFIGURED", message: "Secure exception pagination is not configured.", request_id: auth.requestId } });
  }

  let lastKey: string | null = null;
  if (page.cursor !== null) {
    try {
      const decoded = await decodeCursor(page.cursor, {
        contract_version: page.contract_version,
        query_version: queryVersion,
        exception_family: page.exception_family,
        date_from: page.date_from,
        date_to: page.date_to,
        limit: page.limit,
      }, cursorSecret);
      lastKey = decoded.last_key;
    } catch {
      return response(req, 400, { error: { code: "INVALID_CURSOR", message: "The exception cursor is invalid or expired.", request_id: auth.requestId } });
    }
  }

  try {
    const result = await loadPage({
      date_from: page.date_from,
      date_to: page.date_to,
      limit: page.limit,
      last_key: lastKey,
    });
    const nextCursor = result.has_more && result.next_last_key
      ? await encodeCursor({
          contract_version: page.contract_version,
          query_version: queryVersion,
          exception_family: page.exception_family,
          date_from: page.date_from,
          date_to: page.date_to,
          limit: page.limit,
        }, result.next_last_key, cursorSecret)
      : null;
    return response(req, 200, {
      contract_version: page.contract_version,
      generated_at: new Date().toISOString(),
      exception_family: page.exception_family,
      filters: { date_from: page.date_from, date_to: page.date_to },
      rows: result.rows,
      page: { limit: page.limit, next_cursor: nextCursor },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown";
    const isTimeout = /timeout|57014|canceling statement/i.test(message);
    console.error("Diagnostics exception query failed", {
      requestId: auth.requestId,
      code: isTimeout ? "QUERY_TIMEOUT" : "QUERY_FAILED"
    });
    return response(req, isTimeout ? 504 : 503, {
      error: {
        code: isTimeout ? "PARTITION_INCOMPLETE" : "DIAGNOSTICS_QUERY_UNAVAILABLE",
        message: "The requested exception partition could not be completed.",
        request_id: auth.requestId
      }
    });
  }
}));
