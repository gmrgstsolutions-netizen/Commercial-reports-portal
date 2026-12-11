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

const allowedReports: Record<string, string> = {
  product: "Product-wise dispatch",
  clinker_customer: "Clinker Sales - Customer wise",
  transporter_dispatch: "Dispatches - Transporter wise",
  transporter_day_wise: "Transporter - Day wise",
  under_loading: "Under Loading",
  monthly_yearly: "Month wise - Yearly",
  state: "State / District-wise dispatch",
  trade: "Trade-Non-Trade dispatches",
  invoice: "Invoice-wise",
  scrap: "Scrap Sales",
  scrap_invoice: "Scrap Sales - Invoice Wise",
  weighbridge: "Weighbridge Consolidated",
  weighbridge_transaction: "Weighbridge-Transaction wise",
  weighbridge_raw_material: "Weighbridge Report - Raw-Materials",
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply(405, { error: "Method not allowed" });

  const authorization = req.headers.get("Authorization") ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) return reply(401, { error: "Please sign in again." });

  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!url || !serviceKey) return reply(500, { error: "Activity service is not configured." });

  const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

  try {
    const { data: authData, error: authError } = await admin.auth.getUser(token);
    if (authError || !authData.user) return reply(401, { error: "Your session is invalid. Sign in again." });
    const userId = authData.user.id;
    const { data: profile, error: profileError } = await admin
      .from("profiles").select("id, role, is_active, full_name, email").eq("id", userId).maybeSingle();
    if (profileError) throw profileError;
    if (!profile || profile.is_active !== true || !["admin", "viewer"].includes(profile.role)) {
      return reply(403, { error: "Active app access is required." });
    }

    const body = await req.json();
    const action = String(body.action ?? "");
    const sessionId = String(body.session_id ?? "");
    if (action !== "admin_list" && !uuidPattern.test(sessionId)) {
      return reply(400, { error: "Invalid activity session." });
    }

    if (action === "start") {
      const { data: existing, error: existingError } = await admin.from("app_user_sessions")
        .select("id,user_id").eq("id", sessionId).maybeSingle();
      if (existingError) throw existingError;
      if (existing && existing.user_id !== userId) return reply(403, { error: "Session ownership mismatch." });
      const now = new Date().toISOString();
      const { error } = await admin.from("app_user_sessions").upsert({
        id: sessionId, user_id: userId,
        device_label: String(body.device_label ?? "Android device").slice(0, 120),
        app_version: String(body.app_version ?? "").slice(0, 40),
        login_at: now, last_seen_at: now, logout_at: null, is_active: true,
      }, { onConflict: "id" });
      if (error) throw error;
      return reply(200, { success: true, session_id: sessionId });
    }

    if (action === "heartbeat" || action === "end") {
      const now = new Date().toISOString();
      const patch = action === "heartbeat"
        ? { last_seen_at: now, is_active: true }
        : { last_seen_at: now, logout_at: now, is_active: false };
      const { data, error } = await admin.from("app_user_sessions").update(patch)
        .eq("id", sessionId).eq("user_id", userId).select("id").maybeSingle();
      if (error) throw error;
      if (!data) return reply(404, { error: "Activity session not found." });
      return reply(200, { success: true });
    }

    if (action === "report") {
      if (!Object.hasOwn(allowedReports, String(body.report_key ?? ""))) return reply(400, { error: "Unknown report." });
      const { data: session, error: sessionError } = await admin.from("app_user_sessions")
        .select("id").eq("id", sessionId).eq("user_id", userId).eq("is_active", true).maybeSingle();
      if (sessionError) throw sessionError;
      if (!session) return reply(404, { error: "Active activity session not found." });
      const fromDate = body.selected_from_date == null || body.selected_from_date === "" ? null : String(body.selected_from_date);
      const toDate = body.selected_to_date == null || body.selected_to_date === "" ? null : String(body.selected_to_date);
      if ((fromDate && !datePattern.test(fromDate)) || (toDate && !datePattern.test(toDate))) return reply(400, { error: "Invalid report date." });
      const reportKey = String(body.report_key);
      const { error } = await admin.from("app_report_activity").insert({
        user_id: userId, session_id: sessionId, report_key: reportKey,
        report_name: allowedReports[reportKey], selected_from_date: fromDate, selected_to_date: toDate,
      });
      if (error) throw error;
      return reply(200, { success: true });
    }

    if (action === "admin_list") {
      if (profile.role !== "admin") return reply(403, { error: "Administrator access required." });
      const cutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString();
      const { error: oldEventsError } = await admin.from("app_report_activity").delete().lt("opened_at", cutoff);
      if (oldEventsError) throw oldEventsError;
      const { error: oldSessionsError } = await admin.from("app_user_sessions").delete().lt("login_at", cutoff);
      if (oldSessionsError) throw oldSessionsError;
      const [{ data: sessions, error: sessionsError }, { data: events, error: eventsError }] = await Promise.all([
        admin.from("app_user_sessions").select("id,user_id,device_label,app_version,login_at,last_seen_at,logout_at,is_active")
          .gte("login_at", cutoff).order("last_seen_at", { ascending: false }).limit(250),
        admin.from("app_report_activity").select("id,user_id,session_id,report_key,report_name,selected_from_date,selected_to_date,opened_at")
          .gte("opened_at", cutoff).order("opened_at", { ascending: false }).limit(500),
      ]);
      if (sessionsError) throw sessionsError;
      if (eventsError) throw eventsError;
      const ids = [...new Set([...(sessions ?? []).map((x: any) => x.user_id), ...(events ?? []).map((x: any) => x.user_id)])];
      const { data: profiles, error: usersError } = ids.length
        ? await admin.from("profiles").select("id,full_name,email,role").in("id", ids)
        : { data: [], error: null };
      if (usersError) throw usersError;
      const userMap = new Map<string, { name: string; email: string; role: string }>((profiles ?? []).map((p: any) => [p.id, {
        name: p.full_name || "Official User", email: p.email || "", role: p.role || "",
      }] as [string, { name: string; email: string; role: string }]));
      const nowMs = Date.now();
      const sessionRows = (sessions ?? []).map((x: any) => ({
        ...x, user: userMap.get(x.user_id) ?? { name: "Unknown user", email: "", role: "" },
        online: x.is_active === true && !x.logout_at && (nowMs - new Date(x.last_seen_at).getTime()) <= 120000,
      }));
      const eventRows = (events ?? []).map((x: any) => ({
        ...x, user: userMap.get(x.user_id) ?? { name: "Unknown user", email: "", role: "" },
      }));
      return reply(200, { sessions: sessionRows, report_activity: eventRows, online_threshold_seconds: 120, retention_days: 90 });
    }

    return reply(400, { error: "Unsupported activity action." });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Activity request failed.";
    console.error("app-activity error:", message);
    return reply(500, { error: "Could not update or retrieve user activity." });
  }
});
