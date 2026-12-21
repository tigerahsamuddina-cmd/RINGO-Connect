# RINGO Connect — Prospecting integration audit

**Date:** 21 December 2026  
**Repositories reviewed:** RINGO-Connect and RINGO-SCRAPER  
**Internal CRM:** Read-only design reference; no changes made.

## Findings

- The Scraper is a separate FastAPI service with its own user and session tables, cookie authentication, and CSRF protection.
- Scraper campaign, discovery job, and lead models currently do not include a RINGO Connect workspace identifier.
- Campaign endpoints list, create, update, retrieve, and run records using the standalone Scraper user session. They do not validate Connect workspace membership.
- Discovery requests already accept an explicit provider list, with validation against supported provider names. Preserve this user-selected provider behavior.
- Connect already has a separate Supabase project and workspace-aware CRM tables with RLS policies. The existing Connect schema should remain the source of truth for workspace identity and CRM records.

## Decision

Do not connect the browser directly to the Scraper API and do not expose its session cookie or provider credentials to the browser. Do not allow live prospecting runs from Connect until the Scraper persistence and API enforce workspace ownership.

## Implementation sequence

1. Define a server-to-server contract using a dedicated integration identity and signed, short-lived workspace-scoped claims.
2. Add workspace ownership to campaigns, jobs, results, and usage records, or isolate Connect-owned prospecting data in a dedicated service path.
3. Validate workspace scope on every campaign, run, result, and import operation.
4. Validate selected providers and enforce workspace plan/usage limits before a run.
5. Add idempotent import into Connect companies and contacts.
6. Add cross-tenant tests proving workspace A cannot read, update, run, or import workspace B records.
7. Only then enable the Prospecting run action in the Connect UI.

## Verification status

- The four new Prospecting tables were confirmed present in the dedicated Connect database with RLS enabled.
- Workspace membership policies were verified on campaign reads/writes, run/result reads, and owner/admin usage reads.
- Composite foreign keys were verified for campaign/run ownership and imported CRM record ownership.
- The exposed `public.create_workspace` function is now an invoker wrapper; the elevated implementation is in the private schema. The Supabase security advisor returned no remaining security lints.
- The frontend build has not yet been executed in a local runtime. A GitHub Actions build workflow has been added to verify TypeScript and the Vite production build.

## Safety boundaries

- The internal CRM repository, database, and deployment were not modified.
- The current Scraper database, credentials, and deployment were not modified.
- No production records or secrets were copied.
- This audit is based on source inspection; the Scraper has not yet been modified or deployed for multi-tenancy.

## Server-side handshake implementation (21 December 2026)

A Supabase Edge Function now provides the Connect-side handshake at `scraper-integration`. It accepts the caller's Supabase Auth JWT, resolves the user with the Auth API, checks the requested workspace membership from `workspace_members`, signs a 60-second workspace-scoped HS256 token, and calls the Scraper context endpoint server-to-server. The signed token is never returned to the browser. The function uses the Supabase service key only inside the Edge Function and never trusts client-supplied user IDs or roles.

Required Edge Function secrets/configuration (not yet set or deployed):
- `CONNECT_INTEGRATION_SECRET` — at least 32 random bytes, same value as the Scraper Railway variable.
- `SCRAPER_API_URL` — Scraper API base URL.
- `CONNECT_ALLOWED_ORIGINS` — comma-separated approved Connect origins.

The function currently tests only the authentication handshake. It does not yet expose campaign CRUD, discovery runs, results, or imports. Its default Supabase JWT gateway verification must remain enabled.
