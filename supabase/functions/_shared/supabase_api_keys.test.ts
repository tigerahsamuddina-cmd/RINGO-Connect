import { readApiKey, serviceKeyHeaders } from "./supabase_api_keys.ts";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

Deno.test("prefers the new named default secret key over the legacy key", () => {
  const env: Record<string, string> = {
    SUPABASE_SECRET_KEYS: JSON.stringify({ default: "sb_secret_new_key" }),
    SUPABASE_SERVICE_ROLE_KEY: "legacy-service-role-jwt",
  };
  const key = readApiKey("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEYS", name => env[name]);
  assert(key === "sb_secret_new_key", "expected the opaque secret key to take precedence");
});

Deno.test("falls back to the legacy key when no default opaque key exists", () => {
  const env: Record<string, string> = {
    SUPABASE_SECRET_KEYS: JSON.stringify({ billing: "sb_secret_named_key" }),
    SUPABASE_SERVICE_ROLE_KEY: "legacy-service-role-jwt",
  };
  const key = readApiKey("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEYS", name => env[name]);
  assert(key === "legacy-service-role-jwt", "expected the legacy key fallback");
});

Deno.test("does not put opaque secret keys in Authorization", () => {
  const headers = serviceKeyHeaders("sb_secret_test_key");
  assert(headers.apikey === "sb_secret_test_key", "expected apikey header");
  assert(!("Authorization" in headers), "opaque key must not be sent as a bearer token");
});

Deno.test("keeps the Bearer header for legacy service-role JWT keys", () => {
  const headers = serviceKeyHeaders("legacy-service-role-jwt");
  assert(headers.apikey === "legacy-service-role-jwt", "expected apikey header");
  assert(headers.Authorization === "Bearer legacy-service-role-jwt", "expected legacy bearer header");
});
