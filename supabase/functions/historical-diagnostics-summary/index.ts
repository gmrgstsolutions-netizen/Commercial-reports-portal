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

  // Intentionally unavailable until the independently bounded, read-only SQL
  // definitions and their query-plan/security review are approved.
  return response(req, 503, { error: { code: "DIAGNOSTICS_QUERY_NOT_READY", message: "The diagnostics data query is not enabled yet.", request_id: auth.requestId } });
});
