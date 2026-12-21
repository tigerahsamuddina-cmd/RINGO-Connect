# RINGO Connect workspace team management

## Supported operations

The `workspace-team` Supabase Edge Function is the only write path for workspace membership. The browser never receives a service-role or Supabase secret key.

- Invite a new person by email and send the Supabase invitation email.
- Add an existing RINGO Connect account to the selected workspace.
- Change a member's role.
- Remove a member from the selected workspace.

The function validates the signed-in user with Supabase Auth and resolves that user's actual role from `workspace_members`. Existing Auth accounts are located with the documented paginated Admin user-list API and an exact case-insensitive email comparison; it does not rely on an undocumented server-side email filter. Workspace IDs, target user IDs, and roles sent by the browser are treated as untrusted input.

## Role rules

| Role | Team access |
| --- | --- |
| Owner | Invite any non-owner role, including admins; change or remove any non-owner; retains ownership protection. |
| Admin | Invite managers and members; change or remove managers and members; cannot grant admin or alter another admin. |
| Manager | Cannot manage workspace membership. |
| Member | Cannot manage workspace membership. |

No API operation can create another owner, modify an owner's role, remove an owner, or change/remove the acting user's own membership. The database membership table remains read-only to authenticated clients; server-side writes use the service credential after authorization checks.

## Invitation acceptance

New accounts receive the Supabase invite email. The redirect includes `?invite=1`; after Supabase establishes the invited session, RINGO Connect asks the invited person to set a password before opening the workspace.

Existing accounts are attached to the workspace directly by the authorized owner/admin. Their existing credentials remain unchanged.

## Supabase configuration

The function uses Supabase's built-in `SUPABASE_URL`, publishable/anon key, and service-role/secret key variables. It prefers the new `SUPABASE_PUBLISHABLE_KEYS` and `SUPABASE_SECRET_KEYS` values when present, then falls back to the legacy JWT-based variables for older projects. New `sb_secret_*` keys are sent in the `apikey` header only because they are opaque keys, not JWTs; the signed-in user's access token remains in the `Authorization` header when the function validates the caller. Configure:

- `CONNECT_ALLOWED_ORIGINS`: comma-separated exact RINGO Connect application origins. The code defaults to local development only; configure the actual Connect production origin explicitly.
- `CONNECT_APP_URL`: optional application base URL; defaults to the first allowed origin.
- `CONNECT_INVITE_REDIRECT_URL`: optional full invite redirect URL; defaults to `<CONNECT_APP_URL>/?invite=1`.

Do not point these values at the existing Scraper hostname. RINGO Connect's production hostname must be chosen and configured separately.

The final invite redirect URL must also be included in Supabase Auth's allowed redirect URLs (for example, `https://app.ringooutbound.com/**`). Supabase silently falls back to its Site URL when a requested redirect is not allowlisted.

Do not deploy this function or set production secrets as part of code review. Run the CI Edge Function type-check and frontend build first, then configure the Auth redirect allowlist and function environment when deployment is explicitly approved.
