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
    case "import_result":
      return resultId ? { method: "GET", path: `/api/integrations/connect/results/${resultId}` } : null;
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


async function supabaseRest(
  supabaseUrl: string,
  serviceKey: string,
  table: string,
  query: Record<string, string>,
  method = "GET",
  body?: Record<string, unknown>,
): Promise<{ response: Response; data: unknown }> {
  const url = new URL(`${supabaseUrl}/rest/v1/${table}`);
  for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
  const response = await fetch(url, {
    method,
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(method === "POST" ? { Prefer: "return=representation" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(12_000),
  });
  const text = await response.text();
  let data: unknown = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  return { response, data };
}

async function importApprovedResult(args: {
  result: Record<string, unknown>;
  workspaceId: string;
  userId: string;
  role: string;
  supabaseUrl: string;
  serviceKey: string;
  scraperUrl: string;
  integrationSecret: string;
  scraperToken: string;
}): Promise<{ status: number; body: Record<string, unknown> }> {
  const { result, workspaceId, userId, role, supabaseUrl, serviceKey, scraperUrl, integrationSecret, scraperToken } = args;
  if (!["owner", "admin", "manager"].includes(role)) {
    return { status: 403, body: { error: "Your workspace role cannot import prospects." } };
  }
  if (result.workspace_id !== workspaceId) {
    return { status: 403, body: { error: "The prospect does not belong to this workspace." } };
  }
  if (result.review_status === "imported") {
    const ids = isRecord(result.imported_record_ids) ? result.imported_record_ids : {};
    return {
      status: 200,
      body: { imported: true, already_imported: true, company_id: ids.company_id ?? null, contact_id: ids.contact_id ?? null },
    };
  }
  if (result.review_status !== "approved") {
    return { status: 409, body: { error: "Approve this prospect before importing it." } };
  }

  const companyName = typeof result.company_name === "string" ? result.company_name.trim().slice(0, 180) : "";
  if (!companyName) return { status: 422, body: { error: "The prospect has no valid company name." } };
  const location = [
    typeof result.city === "string" ? result.city : "",
    typeof result.region === "string" ? result.region : "",
    typeof result.country === "string" ? result.country : "",
  ].filter(Boolean).join(", ").slice(0, 240);
  const companyFields: Record<string, unknown> = {
    workspace_id: workspaceId,
    name: companyName,
    created_by: userId,
  };
  if (typeof result.website === "string" && result.website.trim()) companyFields.website = result.website.trim().slice(0, 500);
  if (typeof result.industry === "string" && result.industry.trim()) companyFields.industry = result.industry.trim().slice(0, 180);
  if (location) companyFields.location = location;
  if (typeof result.description === "string" && result.description.trim()) companyFields.description = result.description.trim().slice(0, 4000);

  // Find first using a case-insensitive workspace-scoped lookup; insert only if absent.
  const companyLookup = await supabaseRest(
    supabaseUrl, serviceKey, "companies",
    { select: "id", workspace_id: `eq.${workspaceId}`, name: `ilike.${companyName}`, limit: "1" },
  );
  if (!companyLookup.response.ok) return { status: 502, body: { error: "Could not check for an existing CRM company." } };
  let companyId = Array.isArray(companyLookup.data) && isRecord(companyLookup.data[0])
    ? String(companyLookup.data[0].id ?? "") : "";

  if (!companyId) {
    const companyInsert = await supabaseRest(
      supabaseUrl, serviceKey, "companies", {},
      "POST", companyFields,
    );
    if (companyInsert.response.ok && Array.isArray(companyInsert.data) && isRecord(companyInsert.data[0])) {
      companyId = String(companyInsert.data[0].id ?? "");
    } else if (companyInsert.response.status === 409) {
      const retryLookup = await supabaseRest(
        supabaseUrl, serviceKey, "companies",
        { select: "id", workspace_id: `eq.${workspaceId}`, name: `ilike.${companyName}`, limit: "1" },
      );
      if (retryLookup.response.ok && Array.isArray(retryLookup.data) && isRecord(retryLookup.data[0])) {
        companyId = String(retryLookup.data[0].id ?? "");
      }
    }
  }
  if (!UUID_RE.test(companyId)) return { status: 502, body: { error: "The CRM company could not be created or resolved." } };

  const people = Array.isArray(result.decision_makers) ? result.decision_makers : [];
  const contactIds: string[] = [];
  for (const person of people.slice(0, 10)) {
    if (!isRecord(person)) continue;
    const email = String(person.email ?? person.work_email ?? "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 320) continue;
    const displayName = String(person.full_name ?? person.name ?? "").trim();
    const firstName = String(person.first_name ?? displayName.split(/\s+/)[0] ?? "").trim().slice(0, 100);
    const lastName = String(person.last_name ?? displayName.split(/\s+/).slice(1).join(" ") ?? "").trim().slice(0, 100);
    if (!firstName || !lastName) continue;

    const contactLookup = await supabaseRest(
      supabaseUrl, serviceKey, "contacts",
      { select: "id", workspace_id: `eq.${workspaceId}`, email: `ilike.${email}`, limit: "1" },
    );
    if (!contactLookup.response.ok) continue;
    let contactId = Array.isArray(contactLookup.data) && isRecord(contactLookup.data[0])
      ? String(contactLookup.data[0].id ?? "") : "";
    if (!contactId) {
      const contactFields: Record<string, unknown> = {
        workspace_id: workspaceId,
        company_id: companyId,
        first_name: firstName,
        last_name: lastName,
        email,
        lifecycle_stage: "prospect",
        source: "RINGO Scraper",
        created_by: userId,
      };
      const title = String(person.title ?? person.job_title ?? person.position ?? "").trim().slice(0, 180);
      const phone = String(person.phone ?? person.phone_number ?? "").trim().slice(0, 80);
      if (title) contactFields.title = title;
      if (phone) contactFields.phone = phone;
      const contactInsert = await supabaseRest(
        supabaseUrl, serviceKey, "contacts", {}, "POST", contactFields,
      );
      if (contactInsert.response.ok && Array.isArray(contactInsert.data) && isRecord(contactInsert.data[0])) {
        contactId = String(contactInsert.data[0].id ?? "");
      } else if (contactInsert.response.status === 409) {
        const retryContact = await supabaseRest(
          supabaseUrl, serviceKey, "contacts",
          { select: "id", workspace_id: `eq.${workspaceId}`, email: `ilike.${email}`, limit: "1" },
        );
        if (retryContact.response.ok && Array.isArray(retryContact.data) && isRecord(retryContact.data[0])) {
          contactId = String(retryContact.data[0].id ?? "");
        }
      }
    }
    if (UUID_RE.test(contactId)) contactIds.push(contactId);
  }

  const contactId = contactIds[0] ?? "";
  // The verifier consumes each JTI exactly once. The result-read call already
  // consumed scraperToken, so mint a new short-lived token for the acknowledgement.
  const acknowledgementNow = Math.floor(Date.now() / 1000);
  const acknowledgementToken = await signWorkspaceToken(integrationSecret, {
    iss: "ringo-connect",
    aud: "ringo-scraper",
    sub: userId,
    workspace_id: workspaceId,
    role,
    iat: acknowledgementNow,
    exp: acknowledgementNow + 110,
    jti: crypto.randomUUID(),
  });

  let acknowledgement: Response;
  try {
    acknowledgement = await fetch(
      `${scraperUrl}/api/integrations/connect/results/${String(result.id)}/mark-imported`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${acknowledgementToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ company_id: companyId, contact_id: contactId || null }),
        signal: AbortSignal.timeout(12_000),
      },
    );
  } catch {
    return { status: 502, body: { error: "CRM records were saved, but Scraper could not confirm the import. Retry safely." } };
  }
  if (!acknowledgement.ok) {
    return { status: 502, body: { error: "CRM records were saved, but Scraper did not confirm the import. Retry safely." } };
  }
  return {
    status: 200,
    body: {
      imported: true,
      already_imported: false,
      company_id: companyId,
      contact_id: contactId || null,
      contacts_imported: contactIds.length,
    },
  };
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
    exp: now + 110,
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

  if (!scraperResponse.ok) {
    return json(
      responseBody ?? { error: "RINGO Scraper request failed." },
      scraperResponse.status,
      headers,
    );
  }

  if (body.action === "import_result") {
    if (!isRecord(responseBody)) return json({ error: "RINGO Scraper returned an invalid prospect record." }, 502, headers);
    const imported = await importApprovedResult({
      result: responseBody,
      workspaceId,
      userId: user.id,
      role,
      supabaseUrl,
      serviceKey,
      scraperUrl,
      integrationSecret,
      scraperToken: token,
    });
    return json(imported.body, imported.status, headers);
  }

  if (scraperResponse.status === 204) {
    return new Response(null, { status: 204, headers });
  }
  return json(
    responseBody ?? {},
    scraperResponse.status,
    { ...headers, ...(scraperResponse.headers.get("Allow") ? { Allow: scraperResponse.headers.get("Allow")! } : {}) },
  );
});
