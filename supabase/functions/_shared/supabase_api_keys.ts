type EnvReader = (name: string) => string | undefined;

/**
 * Prefer the current opaque API keys. The legacy JWT-based variables remain
 * a fallback for projects that have not migrated yet.
 */
export function readApiKey(primaryName: string, keyMapName: string, getEnv: EnvReader): string {
  const rawMap = getEnv(keyMapName);
  if (rawMap) {
    try {
      const keys = JSON.parse(rawMap) as Record<string, unknown>;
      if (typeof keys.default === "string" && keys.default) return keys.default;
    } catch {
      // Fall through to the legacy variable for older projects.
    }
  }
  return getEnv(primaryName) ?? "";
}

/**
 * Supabase sb_secret_* keys are opaque API keys, not JWTs. Send them in the
 * apikey header only. Legacy service_role JWT keys also need Authorization
 * so PostgREST and Auth Admin receive the service_role claim.
 */
export function serviceKeyHeaders(serviceKey: string): Record<string, string> {
  const headers: Record<string, string> = { apikey: serviceKey };
  if (!serviceKey.startsWith("sb_secret_")) {
    headers.Authorization = `Bearer ${serviceKey}`;
  }
  return headers;
}
