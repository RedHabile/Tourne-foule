const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};

// Match Number.MAX_SAFE_INTEGER so JS scores remain exact and PostgreSQL bigint can store them.
const MAX_SCORE = Number.MAX_SAFE_INTEGER;
const TOKEN_PATTERN = /^[a-f0-9]{64}$/i;
const NAME_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} .-]{0,18}[\p{L}\p{N}.-]$/u;
const MODES = new Set(["express", "classic", "marathon"]);

function reply(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function normalizeName(value: unknown): string {
  if (typeof value !== "string") return "";
  return value.normalize("NFKC").replace(/[\u0000-\u001f\u007f]/g, "")
    .trim().replace(/\s+/gu, " ").slice(0, 20);
}

async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

const projectUrl = Deno.env.get("SUPABASE_URL");
const secretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
const adminKey = secretKeys.default ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
if (!projectUrl || !adminKey) {
  console.error("Supabase server credentials are not configured.");
}

const adminHeaders: Record<string, string> = {
  "apikey": adminKey ?? "",
  "Content-Type": "application/json",
};
if (adminKey && !adminKey.startsWith("sb_secret_")) {
  adminHeaders.Authorization = `Bearer ${adminKey}`;
}

async function rpc(name: string, args: Record<string, unknown>) {
  if (!projectUrl || !adminKey) throw new Error("server_not_configured");
  const response = await fetch(`${projectUrl}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify(args),
  });
  if (!response.ok) {
    console.error("Supabase RPC failed:", name, response.status);
    throw new Error("database_unavailable");
  }
  return response.json();
}

async function enforceRateLimit(deviceHash: string) {
  const hits = await rpc("tournifoule_bump_rate_limit", { p_device_hash: deviceHash });
  return Number(hits) <= 36;
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    if (request.method === "GET") {
      const header = request.headers.get("Authorization");
      let deviceHash: string | null = null;
      if (header) {
        const token = header.match(/^Bearer\s+(\S+)$/i)?.[1] ?? "";
        if (!TOKEN_PATTERN.test(token)) return reply(401, { error: "invalid_device_token" });
        deviceHash = await hashToken(token);
      }
      const board = await rpc("tournifoule_get_board", { p_device_hash: deviceHash });
      return reply(200, board);
    }

    if (request.method !== "POST") return reply(405, { error: "method_not_allowed" });

    const header = request.headers.get("Authorization");
    const token = header?.match(/^Bearer\s+(\S+)$/i)?.[1] ?? "";
    if (!TOKEN_PATTERN.test(token)) return reply(401, { error: "device_key_required" });
    const deviceHash = await hashToken(token);

    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > 2048) return reply(413, { error: "body_too_large" });
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(raw);
    } catch {
      return reply(400, { error: "invalid_json" });
    }

    if (body.action === "delete") {
      if (!(await enforceRateLimit(deviceHash))) return reply(429, { error: "slow_down" });
      await rpc("tournifoule_delete_score", { p_device_hash: deviceHash });
      return reply(200, { own: null });
    }

    if (body.action !== "submit") return reply(400, { error: "invalid_action" });

    const name = normalizeName(body.name);
    const score = body.score;
    const mode = body.mode;
    if (!NAME_PATTERN.test(name) || name.length < 2 ||
      !Number.isSafeInteger(score) || Number(score) < 1 || Number(score) > MAX_SCORE ||
      typeof mode !== "string" || !MODES.has(mode)) {
      return reply(400, { error: "invalid_player_or_score" });
    }

    if (!(await enforceRateLimit(deviceHash))) return reply(429, { error: "slow_down" });
    await rpc("tournifoule_submit_score", {
      p_device_hash: deviceHash,
      p_player_name: name,
      p_score: score,
      p_mode: mode,
    });
    const board = await rpc("tournifoule_get_board", { p_device_hash: deviceHash });
    return reply(200, { own: board.own ?? null });
  } catch (error) {
    console.error("TourniFoule leaderboard error:", error instanceof Error ? error.message : "unknown");
    return reply(500, { error: "unavailable" });
  }
});
