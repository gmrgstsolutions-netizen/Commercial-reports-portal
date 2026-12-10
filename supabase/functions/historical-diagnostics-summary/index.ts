import { validateSummaryRequest } from "../_shared/request-contract.js";
import { isResponse, preflight, readJsonBody, requireActiveAdmin, response } from "../_shared/diagnostics-auth.ts";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return preflight(req);
  if (req.method !== "POST") return response(req, 405, { error: { code: "METHOD_NOT_ALLOWED", message: "Use POST." } });

  const origin = req.headers.get("Origin");
  if (origin) {
    const check = preflight(new Request(req.url, { method: "OPTIONS", headers: req.headers }));
    if (check.status !== 204) return check;
  }

  const auth = await requireActiveAdmin(req);
  if (isResponse(auth)) return auth;

  const body = await readJsonBody(req);
  if (isResponse(body)) return body;
  const validation = validateSummaryRequest(body);
  if (!validation.ok) return response(req, 400, { error: { code: validation.code, message: "The diagnostics filters are invalid.", request_id: auth.requestId } });

  try {
    const inventory = await loadMonthlyInventory(validation.value);
    return response(req, 200, {
      contract_version: "v1.reconciliation.1",
      generated_at: new Date().toISOString(),
      source_snapshot: {
        query_version: "v1-monthly-inventory-2026-12-10.1",
        completeness: "inventory_only",
        complete: false
      },
      filters: {
        date_from: validation.value.date_from,
        date_to: validation.value.date_to,
        dataset: validation.value.dataset
      },
      inventory,
      overlap_summary: OVERLAP_PASSES.map(pass_key => ({
        pass_key, status: "not_run", reason_code: "OVERLAP_QUERY_PENDING"
      })),
      exception_counts: EXCEPTION_FAMILIES.map(family => ({
        family, status: "not_run", count: null
      })),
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
});
