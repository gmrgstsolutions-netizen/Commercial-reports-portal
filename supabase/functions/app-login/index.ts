import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

function reply(status: number, payload: Record<string, unknown>) {
  return new Response(JSON.stringify(payload), { status, headers: corsHeaders });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply(405, { error: "Method not allowed" });

  try {
    const body = await req.json();
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    if (!email || !email.includes("@") || !password) {
      return reply(400, { error: "Enter your registered email and password." });
    }

    const url = Deno.env.get("SUPABASE_URL") ?? "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    if (!url || !anonKey || !serviceKey) {
      return reply(500, { error: "Login service is not configured." });
    }

    const admin = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const authClient = createClient(url, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("id, role, is_active")
      .eq("email", email)
      .maybeSingle();
    if (profileError) throw profileError;
    if (!profile || !["admin", "viewer"].includes(profile.role) || profile.is_active !== true) {
      return reply(401, { error: "Invalid email or password, or app access is inactive." });
    }

    if (profile.role === "viewer") {
      const { data: security, error: securityError } = await admin
        .from("app_login_security")
        .select("failed_attempts, is_locked")
        .eq("user_id", profile.id)
        .maybeSingle();
      if (securityError) throw securityError;
      if (security?.is_locked) {
        return reply(423, { error: "Your account is locked after 5 unsuccessful password attempts. Contact the administrator to unlock it." });
      }
    }

    const { data, error } = await authClient.auth.signInWithPassword({ email, password });
    if (error || !data.session) {
      if (profile.role === "viewer") {
        const { data: counter, error: counterError } = await admin.rpc("record_app_login_failure", {
          p_user_id: profile.id,
        });
        if (counterError) throw counterError;
        const attempts = Number(counter?.failed_attempts ?? 0);
        if (counter?.is_locked === true || attempts >= 5) {
          const { error: banError } = await admin.auth.admin.updateUserById(profile.id, {
            ban_duration: "876000h",
          });
          if (banError) console.error("Failed to apply Auth lockout ban:", banError.message);
          return reply(423, { error: "Your account is locked after 5 unsuccessful password attempts. Contact the administrator to unlock it." });
        }
        return reply(401, {
          error: "Invalid email or password. " + (5 - attempts) + " unsuccessful attempt(s) remaining before the account is locked.",
        });
      }
      return reply(401, { error: "Invalid email or password." });
    }

    if (profile.role === "viewer") {
      const { error: resetError } = await admin.rpc("reset_app_login_security", {
        p_user_id: profile.id,
      });
      if (resetError) throw resetError;
    }

    return reply(200, { ...data.session, user: data.user });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Login failed. Please try again.";
    console.error("app-login error:", message);
    return reply(500, { error: "Login service temporarily unavailable. Please try again." });
  }
});
