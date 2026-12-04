const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};
const MODES = new Set(["express", "classic", "marathon"]);
const ADMIN_EMAIL = "ethan.ventre2411@gmail.com";
const MAX_SCORE = Number.MAX_SAFE_INTEGER;
function reply(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}
function normalizeName(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.normalize("NFKC").replace(/[\u0000-\u001f\u007f]/g, "").trim().replace(/\s+/gu, " ").slice(0, 20);
}
const projectUrl = Deno.env.get("SUPABASE_URL");
const secretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
const adminKey = secretKeys.default ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const adminHeaders: Record<string, string> = { apikey: adminKey ?? "", "Content-Type": "application/json" };
if (adminKey && !adminKey.startsWith("sb_secret_")) adminHeaders.Authorization = `Bearer ${adminKey}`;

async function authenticatedUser(request: Request) {
  const token = request.headers.get("Authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1] ?? "";
  if (!token || !projectUrl || !adminKey) return null;
  const response = await fetch(`${projectUrl}/auth/v1/user`, { headers: { apikey: adminKey, Authorization: `Bearer ${token}` } });
  if (!response.ok) return null;
  const user = await response.json();
  if (!user?.id || !user?.email) return null;
  return { user, token };
}
async function rpc(name: string, args: Record<string, unknown>) {
  if (!projectUrl || !adminKey) throw new Error("server_not_configured");
  const response = await fetch(`${projectUrl}/rest/v1/rpc/${name}`, { method: "POST", headers: adminHeaders, body: JSON.stringify(args) });
  if (!response.ok) { console.error("RPC failed:", name, response.status); throw new Error("database_unavailable"); }
  return response.json();
}
async function rateLimit(userId: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(userId));
  const hash = [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return Number(await rpc("tournifoule_bump_rate_limit", { p_device_hash: hash })) <= 36;
}
Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    if (request.method === "GET") {
      const auth = await authenticatedUser(request);
      const userId = auth?.user?.id ?? null;
      const board = await rpc("tournifoule_account_get_board", { p_user_id: userId });
      return reply(200, board);
    }
    if (request.method !== "POST") return reply(405, { error: "method_not_allowed" });
    const auth = await authenticatedUser(request);
    if (!auth) return reply(401, { error: "account_required" });
    const user = auth.user as { id: string; email: string; email_confirmed_at?: string | null };
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > 2048) return reply(413, { error: "body_too_large" });
    let body: Record<string, unknown>;
    try { body = JSON.parse(raw); } catch { return reply(400, { error: "invalid_json" }); }
    if (body.action === "admin_reset") {
      if (user.email.toLowerCase() !== ADMIN_EMAIL || !user.email_confirmed_at) return reply(403, { error: "admin_only" });
      const response = await fetch(`${projectUrl}/rest/v1/rpc/tournifoule_admin_reset_for_user`, {
        method: "POST",
        headers: { apikey: request.headers.get("apikey") ?? "", Authorization: `Bearer ${auth.token}`, "Content-Type": "application/json" },
        body: "{}",
      });
      if (!response.ok) return reply(500, { error: "reset_failed" });
      return reply(200, { ok: true, reset_version: Number(await response.json()) });
    }
    if (body.action === "delete") {
      if (!(await rateLimit(user.id))) return reply(429, { error: "slow_down" });
      await rpc("tournifoule_account_delete", { p_user_id: user.id });
      return reply(200, { ok: true });
    }
    if (body.action !== "submit") return reply(400, { error: "invalid_action" });
    const name = normalizeName(body.name);
    const mode = body.mode;
    const score = body.score;
    const timeMs = body.finished === true ? body.timeMs : null;
    if (name.length < 2 || !/^[\p{L}\p{N}][\p{L}\p{N} .-]{0,18}[\p{L}\p{N}.-]$/u.test(name) ||
      typeof mode !== "string" || !MODES.has(mode) || !Number.isSafeInteger(score) || Number(score) < 1 ||
      Number(score) > MAX_SCORE || (timeMs !== null && (!Number.isSafeInteger(timeMs) || Number(timeMs) < 1000 || Number(timeMs) > 86400000))) {
      return reply(400, { error: "invalid_record" });
    }
    if (!(await rateLimit(user.id))) return reply(429, { error: "slow_down" });
    await rpc("tournifoule_account_submit", {
      p_user_id: user.id, p_player_name: name, p_mode: mode, p_score: score, p_time_ms: timeMs,
    });
    return reply(200, { ok: true });
  } catch (error) {
    console.error("TourniFoule leaderboard error:", error instanceof Error ? error.message : "unknown");
    return reply(500, { error: "unavailable" });
  }
});
