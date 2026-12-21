const encoder = new TextEncoder();

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders(), ...headers },
  });

function allowedOrigins(): string[] {
  return (Deno.env.get("CONNECT_ALLOWED_ORIGINS") ??
    "https://app.ringooutbound.com,http://localhost:5173")
    .split(",").map((value) => value.trim()).filter(Boolean);
}

function corsHeaders(): Record<string, string> {
  return {
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function readKey(primaryName: string, keyMapName: string): string {
  const direct = Deno.env.get(primaryName);
  if (direct) return direct;
  const rawMap = Deno.env.get(keyMapName);
  if (!rawMap) return "";
  try {
    const keys = JSON.parse(rawMap) as Record<string, string>;
    return keys.default ?? "";
  } catch {
    return "";
  }
}

function base64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function signWorkspaceToken(
  secret: string,
  claims: Record<string, string | number>,
): Promise<string> {
  const header = base64Url(encoder.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const payload = base64Url(encoder.encode(JSON.stringify(claims)));
  const signingInput = `${header}.${payload}`;
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, encoder.encode(signingInput)),
  );
  return `${signingInput}.${base64Url(signature)}`;
}

type ProxyBody = {
  workspace_id?: unknown;
  action?: unknown;
  campaign_id?: unknown;
  run_id?: unknown;
  result_id?: unknown;
  payload?: unknown;
  limit?: unknown;
  review_status?: unknown;
};

type ScraperCall = { method: string; path: string; body?: Record<string, unknown> };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function resolveScraperCall(body: ProxyBody): ScraperCall | null {
  const action = typeof body.action === "string" ? body.action : "";
  const campaignId = typeof body.campaign_id === "string" && UUID_RE.test(body.campaign_id)
    ? body.campaign_id : "";
  const runId = typeof body.run_id === "string" && UUID_RE.test(body.run_id)
    ? body.run_id : "";
  const resultId = typeof body.result_id === "string" && UUID_RE.test(body.result_id)
    ? body.result_id : "";
  const payload = isRecord(body.payload) ? body.payload : undefined;

  switch (action) {
    case "handshake":
      return { method: "GET", path: "/api/integrations/connect/context" };
    case "list_campaigns":
      return { method: "GET", path: "/api/integrations/connect/campaigns" };
    case "create_campaign":
      return payload ? { method: "POST", path: "/api/integrations/connect/campaigns", body: payload } : null;
    case "get_campaign":
      return campaignId ? { method: "GET", path: `/api/integrations/connect/campaigns/${campaignId}` } : null;
    case "update_campaign":
      return campaignId && payload
        ? { method: "PATCH", path: `/api/integrations/connect/campaigns/${campaignId}`, body: payload }
        : null;
    case "archive_campaign":
      return campaignId ? { method: "DELETE", path: `/api/integrations/connect/campaigns/${campaignId}` } : null;
    case "create_run":
      return campaignId && payload
        ? { method: "POST", path: `/api/integrations/connect/campaigns/${campaignId}/runs`, body: payload }
        : null;
    case "get_run":
      return runId ? { method: "GET", path: `/api/integrations/connect/runs/${runId}` } : null;
    case "cancel_run":
      return runId ? { method: "POST", path: `/api/integrations/connect/runs/${runId}/cancel` } : null;
    case "list_results": {
      if (!campaignId) return null;
      const query = new URLSearchParams();
      const limit = Number(body.limit ?? 100);
      if (!Number.isInteger(limit) || limit < 1 || limit > 500) return null;
      query.set("limit", String(limit));
      if (body.review_status !== undefined) {
        if (!["pending", "approved", "rejected", "imported"].includes(String(body.review_status))) return null;
        query.set("review_status", String(body.review_status));
      }
      return {
        method: "GET",
        path: `/api/integrations/connect/campaigns/${campaignId}/results?${query.toString()}`,
      };
    }
    case "review_result":
      return resultId && payload
        ? { method: "PATCH", path: `/api/integrations/connect/results/${resultId}/review`, body: payload }
        : null;
    default:
      return null;
  }
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("Origin") ?? "";
  const origins = allowedOrigins();
  if (origin && !origins.includes(origin)) {
    return json({ error: "Origin is not allowed." }, 403);
  }
  const headers = corsHeaders();
  if (origin) headers["Access-Control-Allow-Origin"] = origin;

  if (request.method === "OPTIONS") {
    return new Response("ok", { headers });
  }
  if (request.method !== "POST") {
    return json({ error: "Method not allowed." }, 405, { ...headers, Allow: "POST, OPTIONS" });
  }

  const authorization = request.headers.get("Authorization") ?? "";
  const bearer = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!bearer) return json({ error: "Sign in to RINGO Connect first." }, 401, headers);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const publishableKey = readKey("SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEYS");
  const serviceKey = readKey("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEYS");
  const integrationSecret = Deno.env.get("CONNECT_INTEGRATION_SECRET") ?? "";
  const scraperUrl = (Deno.env.get("SCRAPER_API_URL") ?? "").replace(/\/+$/, "");
  if (!supabaseUrl || !publishableKey || !serviceKey || integrationSecret.length < 32 || !scraperUrl) {
    return json({ error: "The secure Scraper bridge is not configured yet." }, 503, headers);
  }

  let body: ProxyBody;
  try {
    const raw = await request.text();
    if (raw.length > 32_000) return json({ error: "Request body is too large." }, 413, headers);
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return json({ error: "A JSON request object is required." }, 400, headers);
    body = parsed as ProxyBody;
  } catch {
    return json({ error: "A valid JSON request is required." }, 400, headers);
  }

  const workspaceId = typeof body.workspace_id === "string" ? body.workspace_id : "";
  if (!UUID_RE.test(workspaceId)) {
    return json({ error: "A valid workspace_id is required." }, 400, headers);
  }
  const scraperCall = resolveScraperCall(body);
  if (!scraperCall) {
    return json({ error: "The requested Scraper operation is invalid or incomplete." }, 400, headers);
  }

  // Resolve the caller through Supabase Auth; never trust client-supplied user IDs or roles.
  const authResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { apikey: publishableKey, Authorization: `Bearer ${bearer}` },
    signal: AbortSignal.timeout(8_000),
  }).catch(() => null);
  if (!authResponse?.ok) return json({ error: "Your RINGO Connect session is invalid." }, 401, headers);
  const user = await authResponse.json();
  if (typeof user.id !== "string" || !UUID_RE.test(user.id)) {
    return json({ error: "Unable to resolve your account." }, 401, headers);
  }

  // Service-role access is confined to this function and used only after Auth validation.
  const membershipUrl = new URL(`${supabaseUrl}/rest/v1/workspace_members`);
  membershipUrl.searchParams.set("select", "role");
  membershipUrl.searchParams.set("workspace_id", `eq.${workspaceId}`);
  membershipUrl.searchParams.set("user_id", `eq.${user.id}`);
  membershipUrl.searchParams.set("limit", "1");
  const membershipResponse = await fetch(membershipUrl, {
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
    signal: AbortSignal.timeout(8_000),
  }).catch(() => null);
  if (!membershipResponse?.ok) {
    return json({ error: "Workspace membership could not be verified." }, 503, headers);
  }
  const memberships = await membershipResponse.json();
  const role = Array.isArray(memberships) ? memberships[0]?.role : null;
  if (!["owner", "admin", "manager", "member"].includes(role)) {
    return json({ error: "You are not a member of this workspace." }, 403, headers);
  }

  const now = Math.floor(Date.now() / 1000);
  const token = await signWorkspaceToken(integrationSecret, {
    iss: "ringo-connect",
    aud: "ringo-scraper",
    sub: user.id,
    workspace_id: workspaceId,
    role,
    iat: now,
    exp: now + 60,
    jti: crypto.randomUUID(),
  });

  // The short-lived signed token is only sent server-to-server; it is never returned to the browser.
  let scraperResponse: Response;
  try {
    scraperResponse = await fetch(`${scraperUrl}${scraperCall.path}`, {
      method: scraperCall.method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(scraperCall.body ? { "Content-Type": "application/json" } : {}),
      },
      ...(scraperCall.body ? { body: JSON.stringify(scraperCall.body) } : {}),
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    return json({ error: "RINGO Scraper could not be reached." }, 502, headers);
  }

  const responseText = await scraperResponse.text();
  let responseBody: unknown;
  try {
    responseBody = responseText ? JSON.parse(responseText) : null;
  } catch {
    responseBody = { error: "RINGO Scraper returned an unreadable response." };
  }
  return json(
    responseBody ?? {},
    scraperResponse.status,
    { ...headers, ...(scraperResponse.headers.get("Allow") ? { Allow: scraperResponse.headers.get("Allow")! } : {}) },
  );
});
