import { isActiveAdminProfile } from "./request-contract.js";

export type AuthorizedAdmin = {
  userId: string;
  requestId: string;
};

const jsonHeaders = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };

function allowedOrigin(req: Request): string | null | false {
  const origin = req.headers.get("Origin");
  if (!origin) return null;
  const configured = (Deno.env.get("DIAGNOSTICS_ALLOWED_ORIGINS") ?? "")
    .split(",").map(value => value.trim()).filter(Boolean);
  return configured.includes(origin) ? origin : false;
}

export function response(req: Request, status: number, payload: Record<string, unknown>) {
  const origin = allowedOrigin(req);
  const headers = new Headers(jsonHeaders);
  if (origin) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Vary", "Origin");
  }
  return new Response(JSON.stringify(payload), { status, headers });
}

export function preflight(req: Request): Response {
  const origin = allowedOrigin(req);
  if (origin === false) return response(req, 403, { error: { code: "ORIGIN_NOT_ALLOWED", message: "Request origin is not allowed." } });
  const headers = new Headers({
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Max-Age": "600",
    "Vary": "Origin"
  });
  if (origin) headers.set("Access-Control-Allow-Origin", origin);
  return new Response(null, { status: 204, headers });
}

export async function requireActiveAdmin(
  req: Request,
  context: { userClaims?: { id?: string } | null; supabase: any },
): Promise<AuthorizedAdmin | Response> {
  const requestId = crypto.randomUUID();
  const userId = context.userClaims?.id;
  if (!userId) {
    return response(req, 401, { error: { code: "UNAUTHENTICATED", message: "A verified signed-in user is required.", request_id: requestId } });
  }

  try {
    // The @supabase/server user-scoped client applies RLS. The existing
    // profiles SELECT policy permits a user to read their own role/status row.
    const { data: profile, error: profileError } = await context.supabase
      .from("profiles")
      .select("id, role, is_active")
      .eq("id", userId)
      .maybeSingle();

    if (profileError) throw profileError;
    if (!isActiveAdminProfile(profile)) {
      return response(req, 403, { error: { code: "FORBIDDEN", message: "Active administrator access is required.", request_id: requestId } });
    }
    return { userId, requestId };
  } catch (error) {
    console.error("Diagnostics authorization failed", { requestId, message: error instanceof Error ? error.message : "unknown" });
    return response(req, 500, { error: { code: "AUTHORIZATION_UNAVAILABLE", message: "Administrator authorization could not be verified.", request_id: requestId } });
  }
}

export async function readJsonBody(req: Request): Promise<Record<string, unknown> | Response> {
  const contentType = req.headers.get("Content-Type") ?? "";
  if (!contentType.toLowerCase().startsWith("application/json")) {
    return response(req, 415, { error: { code: "UNSUPPORTED_MEDIA_TYPE", message: "Content-Type must be application/json." } });
  }
  const contentLength = Number(req.headers.get("Content-Length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > 16 * 1024) {
    return response(req, 413, { error: { code: "BODY_TOO_LARGE", message: "Request body exceeds the allowed size." } });
  }
  try {
    const raw = await req.text();
    if (new TextEncoder().encode(raw).byteLength > 16 * 1024) {
      return response(req, 413, { error: { code: "BODY_TOO_LARGE", message: "Request body exceeds the allowed size." } });
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return response(req, 400, { error: { code: "INVALID_BODY", message: "A JSON object is required." } });
    }
    return parsed as Record<string, unknown>;
  } catch {
    return response(req, 400, { error: { code: "INVALID_JSON", message: "Request body must contain valid JSON." } });
  }
}

export function isResponse(value: unknown): value is Response {
  return value instanceof Response;
}
