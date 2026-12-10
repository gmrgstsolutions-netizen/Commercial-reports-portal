import { withSupabase } from "npm:@supabase/server@1.10.0";
import { validateExceptionPageRequest } from "../_shared/request-contract.js";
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
  if (!validation.ok) return response(req, 400, { error: { code: validation.code, message: "The exception-page filters are invalid.", request_id: auth.requestId } });

  // Intentionally unavailable until each exception family has a reviewed
  // stable keyset query and a verified cursor-signing implementation.
  return response(req, 503, { error: { code: "DIAGNOSTICS_QUERY_NOT_READY", message: "The diagnostics exception query is not enabled yet.", request_id: auth.requestId } });
}));
