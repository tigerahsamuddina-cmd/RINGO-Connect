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
    return json({ error: "Method not allowed." }, 405, { Allow: "POST, OPTIONS" });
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

  let body: { workspace_id?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: "A workspace_id is required." }, 400, headers);
  }
  const workspaceId = typeof body.workspace_id === "string" ? body.workspace_id : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(workspaceId)) {
    return json({ error: "A valid workspace_id is required." }, 400, headers);
  }

  // Resolve the caller through Supabase Auth; never trust client-supplied user IDs or roles.
  const authResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { apikey: publishableKey, Authorization: `Bearer ${bearer}` },
  });
  if (!authResponse.ok) return json({ error: "Your RINGO Connect session is invalid." }, 401, headers);
  const user = await authResponse.json();
  if (typeof user.id !== "string") return json({ error: "Unable to resolve your account." }, 401, headers);

  // Service-role access is confined to this function and used only after Auth validation.
  const membershipUrl = new URL(`${supabaseUrl}/rest/v1/workspace_members`);
  membershipUrl.searchParams.set("select", "role");
  membershipUrl.searchParams.set("workspace_id", `eq.${workspaceId}`);
  membershipUrl.searchParams.set("user_id", `eq.${user.id}`);
  membershipUrl.searchParams.set("limit", "1");
  const membershipResponse = await fetch(membershipUrl, {
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
  });
  if (!membershipResponse.ok) return json({ error: "Workspace membership could not be verified." }, 503, headers);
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

  // The signed token is used only server-to-server and is never returned to the browser.
  let scraperResponse: Response;
  try {
    scraperResponse = await fetch(`${scraperUrl}/api/integrations/connect/context`, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    return json({ error: "RINGO Scraper could not be reached." }, 502, headers);
  }
  if (!scraperResponse.ok) {
    return json({ error: "RINGO Scraper rejected the integration handshake." }, 502, headers);
  }

  const handshake = await scraperResponse.json();
  if (
    handshake.authenticated !== true ||
    handshake.workspace_id !== workspaceId ||
    handshake.user_id !== user.id ||
    handshake.role !== role
  ) {
    return json({ error: "RINGO Scraper returned an invalid workspace context." }, 502, headers);
  }

  return json({
    connected: true,
    workspace_id: workspaceId,
    role,
    token_expires_at: handshake.token_expires_at,
  }, 200, headers);
});
