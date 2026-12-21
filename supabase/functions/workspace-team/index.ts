const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders(), ...headers },
  });

function allowedOrigins(): string[] {
  // Do not assume the Scraper's app.ringooutbound.com host is the Connect app.
  // Production origins must be explicitly configured before this function is deployed.
  return (Deno.env.get("CONNECT_ALLOWED_ORIGINS") ??
    "http://localhost:5173")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

function corsHeaders(): Record<string, string> {
  return {
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function readKey(primaryName: string, keyMapName: string): string {
  // Prefer the current opaque API keys. Supabase keeps the legacy JWT-based
  // variables available during migration, but those keys are being phased out.
  const rawMap = Deno.env.get(keyMapName);
  if (rawMap) {
    try {
      const keys = JSON.parse(rawMap) as Record<string, string>;
      if (typeof keys.default === "string" && keys.default) return keys.default;
    } catch {
      // Fall through to the legacy variable for projects not yet migrated.
    }
  }
  return Deno.env.get(primaryName) ?? "";
}

/**
 * New sb_secret_* keys are opaque API keys, not JWTs. They must be sent only
 * in the apikey header. Legacy service_role JWT keys also need Authorization
 * so PostgREST and Auth Admin receive the service_role claim.
 */
function serviceKeyHeaders(serviceKey: string): Record<string, string> {
  const headers: Record<string, string> = { apikey: serviceKey };
  if (!serviceKey.startsWith("sb_secret_")) {
    headers.Authorization = `Bearer ${serviceKey}`;
  }
  return headers;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_ROLES = ["owner", "admin", "manager", "member"] as const;
type WorkspaceRole = typeof ALLOWED_ROLES[number];
type AssignableRole = Exclude<WorkspaceRole, "owner">;
type TeamAction = "invite" | "change_role" | "remove";

type JsonRecord = Record<string, unknown>;
type AuthUser = { id?: unknown; email?: unknown; email_confirmed_at?: unknown; invited_at?: unknown };

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function readJson(response: Response): Promise<unknown> {
  const raw = await response.text();
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function supabaseRest(
  supabaseUrl: string,
  serviceKey: string,
  table: string,
  query: Record<string, string>,
  method = "GET",
  body?: JsonRecord,
): Promise<{ response: Response; data: unknown }> {
  const url = new URL(`${supabaseUrl}/rest/v1/${table}`);
  for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
  const response = await fetch(url, {
    method,
    headers: {
      ...serviceKeyHeaders(serviceKey),
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(method === "POST" || method === "PATCH" || method === "DELETE"
        ? { Prefer: "return=representation" }
        : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(10_000),
  });
  return { response, data: await readJson(response) };
}

async function findAuthUserByEmail(
  supabaseUrl: string,
  serviceKey: string,
  email: string,
): Promise<{ user: AuthUser | null; failed: boolean }> {
  const url = new URL(`${supabaseUrl}/auth/v1/admin/users`);
  url.searchParams.set("filter", email);
  url.searchParams.set("page", "1");
  url.searchParams.set("per_page", "1000");
  const response = await fetch(url, {
    headers: serviceKeyHeaders(serviceKey),
    signal: AbortSignal.timeout(10_000),
  });
  const data = await readJson(response);
  if (!response.ok || !isRecord(data)) return { user: null, failed: true };
  const users = Array.isArray(data.users) ? data.users as AuthUser[] : [];
  const user = users.find((candidate) =>
    typeof candidate.id === "string" &&
    UUID_RE.test(candidate.id) &&
    typeof candidate.email === "string" &&
    candidate.email.toLowerCase() === email
  ) ?? null;
  return { user, failed: false };
}

async function findMembership(
  supabaseUrl: string,
  serviceKey: string,
  workspaceId: string,
  userId: string,
): Promise<{ membership: { role?: unknown } | null; failed: boolean }> {
  const result = await supabaseRest(
    supabaseUrl,
    serviceKey,
    "workspace_members",
    {
      select: "user_id,role",
      workspace_id: `eq.${workspaceId}`,
      user_id: `eq.${userId}`,
      limit: "1",
    },
  );
  if (!result.response.ok) return { membership: null, failed: true };
  const rows = Array.isArray(result.data) ? result.data : [];
  return {
    membership: isRecord(rows[0]) ? rows[0] as { role?: unknown } : null,
    failed: false,
  };
}

function actorCanManageTarget(actorRole: WorkspaceRole, targetRole: WorkspaceRole): boolean {
  if (targetRole === "owner") return false;
  if (actorRole === "owner") return true;
  return actorRole === "admin" && targetRole !== "admin";
}

async function inviteMember(args: {
  supabaseUrl: string;
  serviceKey: string;
  workspaceId: string;
  actorRole: WorkspaceRole;
  email: string;
  fullName: string;
  role: AssignableRole;
  allowed: string[];
}): Promise<{ status: number; body: JsonRecord }> {
  const { supabaseUrl, serviceKey, workspaceId, actorRole, email, fullName, role, allowed } = args;

  if (!EMAIL_RE.test(email) || email.length > 320) {
    return { status: 400, body: { error: "Enter a valid work email address." } };
  }
  if (!["admin", "manager", "member"].includes(role)) {
    return { status: 400, body: { error: "Choose a valid workspace role." } };
  }
  if (role === "admin" && actorRole !== "owner") {
    return { status: 403, body: { error: "Only the workspace owner can invite an admin." } };
  }

  let targetUser: AuthUser | null = null;
  let invited = false;
  const lookup = await findAuthUserByEmail(supabaseUrl, serviceKey, email);
  if (lookup.failed) {
    return { status: 503, body: { error: "The account directory could not be checked. Try again." } };
  }
  targetUser = lookup.user;

  if (targetUser && typeof targetUser.id === "string") {
    const existing = await findMembership(supabaseUrl, serviceKey, workspaceId, targetUser.id);
    if (existing.failed) {
      return { status: 503, body: { error: "Workspace membership could not be checked. Try again." } };
    }
    if (existing.membership) {
      return { status: 409, body: { error: "This person is already a member of the workspace." } };
    }
  }

  if (!targetUser) {
    const configuredAppUrl = (Deno.env.get("CONNECT_APP_URL") ?? allowed[0] ?? "https://app.ringooutbound.com")
      .replace(/\/+$/, "");
    let redirectTo = Deno.env.get("CONNECT_INVITE_REDIRECT_URL") ?? `${configuredAppUrl}/?invite=1`;
    try {
      const redirectUrl = new URL(redirectTo);
      if (!allowed.includes(redirectUrl.origin)) {
        return { status: 503, body: { error: "The invitation redirect URL is not in the allowed application origins." } };
      }
    } catch {
      return { status: 503, body: { error: "The invitation redirect URL is invalid." } };
    }

    const inviteUrl = new URL(`${supabaseUrl}/auth/v1/invite`);
    inviteUrl.searchParams.set("redirect_to", redirectTo);
    const inviteResponse = await fetch(inviteUrl, {
      method: "POST",
      headers: {
        ...serviceKeyHeaders(serviceKey),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email,
        data: { full_name: fullName || email.split("@")[0] },
      }),
      signal: AbortSignal.timeout(15_000),
    });
    const invitedUser = await readJson(inviteResponse);
    if (inviteResponse.ok && isRecord(invitedUser) && typeof invitedUser.id === "string" && UUID_RE.test(invitedUser.id)) {
      targetUser = invitedUser as AuthUser;
      invited = true;
    } else {
      // A different administrator may have created this account after the first lookup.
      const retry = await findAuthUserByEmail(supabaseUrl, serviceKey, email);
      if (retry.failed) {
        return { status: 503, body: { error: "The invitation could not be completed. Retry the invitation." } };
      }
      targetUser = retry.user;
      if (!targetUser || typeof targetUser.id !== "string") {
        const message = isRecord(invitedUser) && typeof invitedUser.msg === "string"
          ? invitedUser.msg
          : "Supabase could not send the invitation. Check the email configuration and try again.";
        return { status: inviteResponse.status >= 400 && inviteResponse.status < 500 ? inviteResponse.status : 502, body: { error: message } };
      }
    }
  }

  if (!targetUser || typeof targetUser.id !== "string" || !UUID_RE.test(targetUser.id)) {
    return { status: 502, body: { error: "The invited account could not be resolved." } };
  }

  const insert = await supabaseRest(
    supabaseUrl,
    serviceKey,
    "workspace_members",
    {},
    "POST",
    { workspace_id: workspaceId, user_id: targetUser.id, role },
  );
  if (!insert.response.ok) {
    const retry = await findMembership(supabaseUrl, serviceKey, workspaceId, targetUser.id);
    if (retry.membership) {
      return { status: 409, body: { error: "This person is already a member of the workspace." } };
    }
    return {
      status: 502,
      body: {
        error: "The account was found, but workspace access could not be added. Retry the invitation to finish safely.",
      },
    };
  }

  return {
    status: 200,
    body: {
      ok: true,
      invited,
      message: invited
        ? `Invitation sent to ${email}.`
        : `${email} was added to the workspace.`,
    },
  };
}

async function handleMemberAction(args: {
  supabaseUrl: string;
  serviceKey: string;
  workspaceId: string;
  actorId: string;
  actorRole: WorkspaceRole;
  targetUserId: string;
  action: "change_role" | "remove";
  role?: AssignableRole;
}): Promise<{ status: number; body: JsonRecord }> {
  const { supabaseUrl, serviceKey, workspaceId, actorId, actorRole, targetUserId, action, role } = args;
  if (!UUID_RE.test(targetUserId)) {
    return { status: 400, body: { error: "A valid member account is required." } };
  }
  if (targetUserId === actorId) {
    return { status: 400, body: { error: "You cannot change or remove your own workspace access." } };
  }

  const target = await findMembership(supabaseUrl, serviceKey, workspaceId, targetUserId);
  if (target.failed) return { status: 503, body: { error: "Workspace membership could not be checked. Try again." } };
  if (!target.membership) return { status: 404, body: { error: "That person is not a member of this workspace." } };

  const targetRole = String(target.membership.role ?? "") as WorkspaceRole;
  if (!ALLOWED_ROLES.includes(targetRole) || !actorCanManageTarget(actorRole, targetRole)) {
    return { status: 403, body: { error: "You do not have permission to manage this person's access." } };
  }

  if (action === "change_role") {
    if (!role || !["admin", "manager", "member"].includes(role)) {
      return { status: 400, body: { error: "Choose a valid workspace role." } };
    }
    if (role === "admin" && actorRole !== "owner") {
      return { status: 403, body: { error: "Only the workspace owner can grant admin access." } };
    }
    const update = await supabaseRest(
      supabaseUrl,
      serviceKey,
      "workspace_members",
      { workspace_id: `eq.${workspaceId}`, user_id: `eq.${targetUserId}` },
      "PATCH",
      { role },
    );
    if (!update.response.ok) {
      return { status: 502, body: { error: "The workspace role could not be updated. Try again." } };
    }
    return { status: 200, body: { ok: true, message: "Workspace role updated." } };
  }

  const removal = await supabaseRest(
    supabaseUrl,
    serviceKey,
    "workspace_members",
    { workspace_id: `eq.${workspaceId}`, user_id: `eq.${targetUserId}` },
    "DELETE",
  );
  if (!removal.response.ok) {
    return { status: 502, body: { error: "Workspace access could not be removed. Try again." } };
  }
  return { status: 200, body: { ok: true, message: "Member removed from this workspace." } };
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("Origin") ?? "";
  const origins = allowedOrigins();
  if (origin && !origins.includes(origin)) {
    return json({ error: "Origin is not allowed." }, 403);
  }
  const headers = {
    ...corsHeaders(),
    ...(origin ? { "Access-Control-Allow-Origin": origin } : {}),
  };

  if (request.method === "OPTIONS") return new Response("ok", { headers });
  if (request.method !== "POST") {
    return json({ error: "Method not allowed." }, 405, { ...headers, Allow: "POST, OPTIONS" });
  }

  const authorization = request.headers.get("Authorization") ?? "";
  const bearer = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!bearer) return json({ error: "Sign in to RINGO Connect first." }, 401, headers);

  const supabaseUrl = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/+$/, "");
  const publishableKey = readKey("SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEYS");
  const serviceKey = readKey("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEYS");
  if (!supabaseUrl || !publishableKey || !serviceKey) {
    return json({ error: "The secure team management service is not configured." }, 503, headers);
  }

  let body: JsonRecord;
  try {
    const raw = await request.text();
    if (raw.length > 10_000) return json({ error: "Request body is too large." }, 413, headers);
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return json({ error: "A JSON request object is required." }, 400, headers);
    body = parsed;
  } catch {
    return json({ error: "A valid JSON request is required." }, 400, headers);
  }

  const workspaceId = typeof body.workspace_id === "string" ? body.workspace_id : "";
  const action = typeof body.action === "string" ? body.action as TeamAction : "";
  if (!UUID_RE.test(workspaceId)) {
    return json({ error: "A valid workspace_id is required." }, 400, headers);
  }
  if (action !== "invite" && action !== "change_role" && action !== "remove") {
    return json({ error: "The requested team operation is not supported." }, 400, headers);
  }

  // Resolve the signed-in user through Auth; client-supplied IDs and role claims are ignored.
  const authResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { apikey: publishableKey, Authorization: `Bearer ${bearer}` },
    signal: AbortSignal.timeout(8_000),
  }).catch(() => null);
  if (!authResponse?.ok) return json({ error: "Your RINGO Connect session is invalid." }, 401, headers);
  const authUser = await readJson(authResponse);
  if (!isRecord(authUser) || typeof authUser.id !== "string" || !UUID_RE.test(authUser.id)) {
    return json({ error: "Unable to resolve your signed-in account." }, 401, headers);
  }

  // Check the caller's actual role for the workspace using server-only credentials.
  const membership = await findMembership(supabaseUrl, serviceKey, workspaceId, authUser.id);
  if (membership.failed) return json({ error: "Workspace membership could not be verified." }, 503, headers);
  const actorRole = String(membership.membership?.role ?? "") as WorkspaceRole;
  if (!membership.membership || !["owner", "admin"].includes(actorRole)) {
    return json({ error: "Only workspace owners and admins can manage team access." }, 403, headers);
  }

  let result: { status: number; body: JsonRecord };
  if (action === "invite") {
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const fullName = typeof body.full_name === "string" ? body.full_name.trim().slice(0, 120) : "";
    const role = typeof body.role === "string" ? body.role as AssignableRole : "member";
    result = await inviteMember({
      supabaseUrl,
      serviceKey,
      workspaceId,
      actorRole,
      email,
      fullName,
      role,
      allowed: origins,
    });
  } else {
    const targetUserId = typeof body.user_id === "string" ? body.user_id : "";
    const role = typeof body.role === "string" ? body.role as AssignableRole : undefined;
    result = await handleMemberAction({
      supabaseUrl,
      serviceKey,
      workspaceId,
      actorId: authUser.id,
      actorRole,
      targetUserId,
      action,
      role,
    });
  }

  return json(result.body, result.status, headers);
});
