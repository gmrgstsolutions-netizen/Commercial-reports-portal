import { createClient } from "npm:@supabase/supabase-js@2.57.0";
import { isActiveAdminProfile } from "./request-contract.js";

export type AuthorizedAdmin = {
  userId: string;
  requestId: string;
};

const jsonHeaders = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };

export function resolveServerApiKey(secretKeysJson: string | null, legacyServiceRoleKey: string | null): string | null {
  if (secretKeysJson) {
    try {
      const parsed = JSON.parse(secretKeysJson);
      if (parsed && typeof parsed.default === "string" && parsed.default.trim()) return parsed.default;
    } catch {
      // Fall through to the legacy key only for projects not yet migrated.
    }
  }
  return legacyServiceRoleKey?.trim() || null;
}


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

export async function requireActiveAdmin(req: Request): Promise<AuthorizedAdmin | Response> {
  const requestId = crypto.randomUUID();
  const authorization = req.headers.get("Authorization") ?? "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) return response(req, 401, { error: { code: "UNAUTHENTICATED", message: "A valid signed-in session is required.", request_id: requestId } });

  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const serverKey = resolveServerApiKey(
    Deno.env.get("SUPABASE_SECRET_KEYS"),
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
  ) ?? "";
  if (!url || !serverKey) {
    console.error("Diagnostics auth configuration missing", { requestId });
    return response(req, 503, { error: { code: "SERVICE_NOT_CONFIGURED", message: "Diagnostics service is not configured.", request_id: requestId } });
  }

  const admin = createClient(url, serverKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }
  });
  try {
    const { data: authData, error: authError } = await admin.auth.getUser(match[1]);
    if (authError || !authData.user) {
      return response(req, 401, { error: { code: "UNAUTHENTICATED", message: "The signed-in session is invalid or expired.", request_id: requestId } });
    }

    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("id, role, is_active")
      .eq("id", authData.user.id)
      .maybeSingle();

    if (profileError) throw profileError;
    if (!isActiveAdminProfile(profile)) {
      return response(req, 403, { error: { code: "FORBIDDEN", message: "Active administrator access is required.", request_id: requestId } });
    }
    return { userId: authData.user.id, requestId };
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
