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

  const authorization = req.headers.get("Authorization") ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) return reply(401, { error: "Sign in as an administrator first." });

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return reply(500, { error: "Server configuration is incomplete." });

  const admin = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    const { data: authData, error: authError } = await admin.auth.getUser(token);
    if (authError || !authData.user) return reply(401, { error: "Your session is invalid. Sign in again." });

    const callerId = authData.user.id;
    const { data: caller, error: callerError } = await admin
      .from("profiles")
      .select("id, role, is_active")
      .eq("id", callerId)
      .maybeSingle();

    if (callerError) throw callerError;
    if (!caller || caller.role !== "admin" || caller.is_active !== true) {
      return reply(403, { error: "Active administrator access required." });
    }

    const body = await req.json();
    const action = String(body.action ?? "");

    if (action === "create") {
      const fullName = String(body.full_name ?? "").trim();
      const email = String(body.email ?? "").trim().toLowerCase();
      const password = String(body.temporary_password ?? "");
      if (!fullName || !email || !email.includes("@")) {
        return reply(400, { error: "Enter a valid viewer name and email address." });
      }
      if (password.length < 8) return reply(400, { error: "Temporary password must contain at least 8 characters." });

      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      });
      if (createError) return reply(400, { error: createError.message });

      const userId = created.user.id;
      const { error: profileError } = await admin.from("profiles").upsert({
        id: userId,
        email,
        full_name: fullName,
        role: "viewer",
        is_active: true,
        must_change_password: true,
      }, { onConflict: "id" });

      if (profileError) {
        await admin.auth.admin.deleteUser(userId);
        throw profileError;
      }
      await admin.from("app_login_security").upsert({
        user_id: userId, failed_attempts: 0, is_locked: false, updated_at: new Date().toISOString(),
      }, { onConflict: "user_id" });
      return reply(200, { success: true, user_id: userId, message: "Viewer account created. The viewer must change the temporary password at first login." });
    }

    if (action === "deactivate" || action === "reactivate") {
      const userId = String(body.user_id ?? "").trim();
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
        return reply(400, { error: "Invalid viewer account." });
      }
      if (userId === callerId) return reply(400, { error: "You cannot change your own administrator account here." });

      const { data: target, error: targetError } = await admin
        .from("profiles")
        .select("id, role")
        .eq("id", userId)
        .maybeSingle();
      if (targetError) throw targetError;
      if (!target || target.role !== "viewer") return reply(404, { error: "Viewer account not found." });

      const isActive = action === "reactivate";
      const { error: authUpdateError } = await admin.auth.admin.updateUserById(userId, {
        ban_duration: isActive ? "none" : "876000h",
      });
      if (authUpdateError) throw authUpdateError;

      const { error: profileUpdateError } = await admin
        .from("profiles")
        .update({ is_active: isActive })
        .eq("id", userId);
      if (profileUpdateError) throw profileUpdateError;

      return reply(200, {
        success: true,
        is_active: isActive,
        message: isActive ? "Viewer account reactivated." : "Viewer account deactivated.",
      });
    }

    if (action === "reset_password" || action === "unlock") {
      const userId = String(body.user_id ?? "").trim();
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
        return reply(400, { error: "Invalid viewer account." });
      }
      if (userId === callerId) return reply(400, { error: "You cannot reset or unlock your own administrator account here." });

      const { data: target, error: targetError } = await admin
        .from("profiles")
        .select("id, role, is_active")
        .eq("id", userId)
        .maybeSingle();
      if (targetError) throw targetError;
      if (!target || target.role !== "viewer") return reply(404, { error: "Viewer account not found." });
      if (!target.is_active) return reply(400, { error: "This viewer account is inactive. Reactivate it before resetting or unlocking." });

      if (action === "reset_password") {
        const password = String(body.temporary_password ?? "");
        if (password.length < 8) return reply(400, { error: "Temporary password must contain at least 8 characters." });
        const { error: passwordError } = await admin.auth.admin.updateUserById(userId, {
          password,
          ban_duration: "none",
        });
        if (passwordError) throw passwordError;
        const { error: profileUpdateError } = await admin
          .from("profiles")
          .update({ must_change_password: true })
          .eq("id", userId);
        if (profileUpdateError) throw profileUpdateError;
      } else {
        const { error: unlockError } = await admin.auth.admin.updateUserById(userId, {
          ban_duration: "none",
        });
        if (unlockError) throw unlockError;
      }

      const { error: securityError } = await admin.from("app_login_security").upsert({
        user_id: userId,
        failed_attempts: 0,
        is_locked: false,
        updated_at: new Date().toISOString(),
      }, { onConflict: "user_id" });
      if (securityError) throw securityError;

      return reply(200, {
        success: true,
        must_change_password: action === "reset_password",
        message: action === "reset_password"
          ? "Password reset. The user must change the temporary password at next login."
          : "Account unlocked. Failed-attempt count reset to zero.",
      });
    }

    return reply(400, { error: "Unsupported action." });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Request failed.";
    console.error("manage-viewers error:", message);
    return reply(500, { error: "The administrator request could not be completed." });
  }
});
