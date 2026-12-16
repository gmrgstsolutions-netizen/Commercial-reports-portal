import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-supabase-api-version, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version, x-supabase-client-env",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const ITERATIONS = 310000;
const PIN_RE = /^\d{4}$/;

function reply(status: number, payload: Record<string, unknown>) {
  return new Response(JSON.stringify(payload), { status, headers: corsHeaders });
}
function b64(bytes: Uint8Array) {
  let s = ""; for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}
function fromB64(value: string) {
  return Uint8Array.from(atob(value), c => c.charCodeAt(0));
}
function jwtPayload(token: string) {
  const part = token.split(".")[1];
  if (!part) throw new Error("Invalid access token");
  const normalized = part.replace(/-/g, "+").replace(/_/g, "/");
  return JSON.parse(atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=")));
}
async function derive(pin: string, salt: Uint8Array, iterations: number) {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, material, 256);
  return new Uint8Array(bits);
}
function equal(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let diff = 0; for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
function randomBytes(n: number) { const b = new Uint8Array(n); crypto.getRandomValues(b); return b; }

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply(405, { error: "Method not allowed" });
  const authorization = req.headers.get("Authorization") ?? "";
  const accessToken = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!accessToken) return reply(401, { error: "Please sign in again." });

  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? "";
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!url || !anon || !service) return reply(500, { error: "PIN service is not configured." });

  const authClient = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${accessToken}` } }, auth: { persistSession: false, autoRefreshToken: false } });
  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });

  try {
    const { data: auth, error: authError } = await authClient.auth.getUser();
    if (authError || !auth.user) return reply(401, { error: "Your login session is invalid. Sign in again." });
    const claims = jwtPayload(accessToken);
    const authSessionId = String(claims.session_id ?? "");
    if (!/^[0-9a-f-]{36}$/i.test(authSessionId)) return reply(401, { error: "Your login session cannot be verified. Sign in again." });

    const { data: profile, error: profileError } = await admin.from("profiles")
      .select("id,role,is_active").eq("id", auth.user.id).maybeSingle();
    if (profileError) throw profileError;
    const allowed = ["admin", "uploader", "dispatch_uploader", "weighbridge_uploader", "viewer"];
    if (!profile || profile.is_active !== true || !allowed.includes(profile.role)) return reply(403, { error: "Active portal access is required." });

    const body = await req.json();
    const action = String(body.action ?? "");
    if (action === "status") {
      const { data: credential, error } = await admin.from("portal_pin_credentials").select("user_id").eq("user_id", auth.user.id).maybeSingle();
      if (error) throw error;
      return reply(200, { pin_configured: !!credential });
    }

    if (action === "setup" || action === "unlock") {
      const pin = String(body.pin ?? "");
      if (!PIN_RE.test(pin)) return reply(400, { error: "Enter a valid four-digit PIN." });
      const { data: credential, error: credentialError } = await admin.from("portal_pin_credentials").select("*").eq("user_id", auth.user.id).maybeSingle();
      if (credentialError) throw credentialError;

      if (action === "setup") {
        if (credential) return reply(409, { error: "A PIN is already configured. Ask an administrator to reset it." });
        const salt = randomBytes(16);
        const hash = await derive(pin, salt, ITERATIONS);
        const { error } = await admin.from("portal_pin_credentials").insert({
          user_id: auth.user.id, pin_salt: b64(salt), pin_hash: b64(hash), hash_iterations: ITERATIONS,
          failed_attempts: 0, locked_until: null,
        });
        if (error) throw error;
      } else {
        if (!credential) return reply(409, { error: "PIN setup is required before unlocking." });
        if (credential.locked_until && new Date(credential.locked_until).getTime() > Date.now()) {
          return reply(423, { error: "PIN is temporarily locked. Try again later or contact the administrator." });
        }
        const candidate = await derive(pin, fromB64(credential.pin_salt), Number(credential.hash_iterations));
        if (!equal(candidate, fromB64(credential.pin_hash))) {
          const { data: failureRows, error } = await admin.rpc("record_portal_pin_failure", { p_user_id: auth.user.id });
          if (error) throw error;
          const failure = failureRows?.[0];
          const lockedUntil = failure?.locked_until ?? null;
          const attempts = Number(failure?.failed_attempts ?? 0);
          return reply(401, { error: lockedUntil ? "Too many incorrect PIN attempts. PIN locked for 15 minutes." : `Incorrect PIN. ${5 - attempts} attempt(s) remaining.` });
        }
        const { error } = await admin.from("portal_pin_credentials").update({ failed_attempts: 0, locked_until: null, updated_at: new Date().toISOString() }).eq("user_id", auth.user.id);
        if (error) throw error;
      }

      const opaque = b64(randomBytes(32));
      const tokenHashBytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(opaque)));
      const tokenHash = Array.from(tokenHashBytes, b => b.toString(16).padStart(2, "0")).join("");
      const { data: created, error: createError } = await admin.from("portal_app_sessions").insert({
        user_id: auth.user.id, auth_session_id: authSessionId, token_hash: tokenHash,
        last_seen_at: new Date().toISOString(), expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
        user_agent: (req.headers.get("user-agent") ?? "").slice(0, 300),
      }).select("id").single();
      if (createError) throw createError;
      return reply(200, { success: true, app_session_id: created.id, app_session_token: opaque, idle_timeout_seconds: 900 });
    }

    if (action === "heartbeat") {
      const appToken = String(body.app_session_token ?? "");
      const appSessionId = String(body.app_session_id ?? "");
      if (!appToken || !/^[0-9a-f-]{36}$/i.test(appSessionId)) return reply(400, { error: "Invalid portal session." });
      const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(appToken)));
      const tokenHash = Array.from(digest, b => b.toString(16).padStart(2, "0")).join("");
      const now = new Date().toISOString();
      const { data, error } = await admin.from("portal_app_sessions").update({
        last_seen_at: now, expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      }).eq("id", appSessionId).eq("user_id", auth.user.id).eq("auth_session_id", authSessionId)
        .eq("token_hash", tokenHash).is("revoked_at", null).gt("expires_at", now)
        .select("id").maybeSingle();
      if (error) throw error;
      if (!data) return reply(401, { error: "Portal session expired. Unlock with your PIN." });
      return reply(200, { success: true, idle_timeout_seconds: 900 });
    }

    if (action === "admin_reset") {
      if (profile.role !== "admin") return reply(403, { error: "Administrator access required." });
      const target = String(body.user_id ?? "");
      if (!/^[0-9a-f-]{36}$/i.test(target)) return reply(400, { error: "Invalid user." });
      const { error: revokeError } = await admin.from("portal_app_sessions").update({ revoked_at: new Date().toISOString() }).eq("user_id", target).is("revoked_at", null);
      if (revokeError) throw revokeError;
      const { error: deleteError } = await admin.from("portal_pin_credentials").delete().eq("user_id", target);
      if (deleteError) throw deleteError;
      return reply(200, { success: true });
    }

    if (action === "revoke_current") {
      const id = String(body.app_session_id ?? "");
      const { error } = await admin.from("portal_app_sessions").update({ revoked_at: new Date().toISOString() })
        .eq("id", id).eq("user_id", auth.user.id).is("revoked_at", null);
      if (error) throw error;
      return reply(200, { success: true });
    }
    return reply(400, { error: "Unsupported PIN action." });
  } catch (error) {
    console.error("portal-pin-session:", error instanceof Error ? error.message : error);
    return reply(500, { error: "PIN service temporarily unavailable." });
  }
});
