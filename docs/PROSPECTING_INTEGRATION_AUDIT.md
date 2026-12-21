# RINGO Connect — Prospecting integration audit

**Date:** 21 December 2026  
**Repositories reviewed:** `RINGO-Connect` and `RINGO-SCRAPER`  
**Internal CRM:** Read-only design reference; no changes made.

## Architecture decision

RINGO Connect is a separate commercial product with its own Supabase project and workspace-aware CRM tables. RINGO Scraper remains a separate FastAPI service. The Connect browser never calls the Scraper API directly and never receives the Scraper integration token, shared signing secret, provider credentials, or Supabase service key.

Connect uses a Supabase Edge Function as a server-side proxy. The function validates the caller through Supabase Auth, resolves current workspace membership, mints a short-lived HS256 workspace token, and calls only an explicit allowlist of Scraper integration actions.

## Implemented workspace boundary

The Scraper legacy tables `campaigns`, `discovery_jobs`, and `leads` are internal single-workspace records without tenant keys. They are not used by Connect.

PR #4 in RINGO-SCRAPER adds separate workspace-owned tables:
- `connect_campaigns`
- `connect_runs`
- `connect_results`
- `connect_usage`

Every record carries a non-null `workspace_id`. Composite foreign keys tie runs and results to their parents within the same workspace. Connect routes scope reads and writes by the verified token workspace. The workspace ID is never accepted from an untrusted request field as an authorization source.

The legacy Scraper routes, models, cookie sessions, and CSRF protections remain unchanged.

## Implemented Connect prospecting API

The signed-token integration now supports:
- List, create, read, update, and archive campaigns.
- Select a validated subset of Geoapify, Foursquare Places, OpenStreetMap / Overpass, and Overture Maps.
- Create idempotent discovery runs from the campaign's saved provider selection.
- Read run status and cancel a run.
- List workspace-scoped company prospect results.
- Approve or reject a prospect.
- Retrieve an approved result and acknowledge import after Connect CRM records have been saved.

The Connect-only discovery worker reuses the Scraper's provider clients and pure normalization/scoring helpers, but persists only to `connect_*` tables. It does not read/write legacy campaigns, jobs, or leads.

## People enrichment and caches

Person-level GetProspect enrichment is deliberately disabled for Connect. The legacy Scraper's people cache is cross-campaign and not workspace-scoped; Connect must not reuse it across customer tenants.

Connect discovery currently produces company-level prospects. The import bridge creates the company in the Connect workspace and imports a decision-maker contact only if an approved result contains a valid email and usable name. Since tenant-safe people enrichment is not enabled yet, imported contact counts may be zero. A dedicated workspace-safe people provider/cache remains future work.

The Connect worker also does not use the Scraper's legacy global website-enrichment, AI, or public-data cache pipeline at this stage.

## CRM import safety

The Edge Function:
1. Revalidates the caller and workspace membership for every request.
2. Restricts import to workspace owners, admins, and managers.
3. Fetches the prospect from a workspace-scoped Scraper route.
4. Requires the result to be approved.
5. Searches for an existing company within the same Connect workspace before inserting.
6. Searches for existing contacts by workspace and case-insensitive email before inserting.
7. Calls the Scraper acknowledgement endpoint only after the CRM records are resolved.
8. Handles a retry after a lost response by returning already-imported record IDs rather than intentionally duplicating records.

The Scraper itself never writes customer CRM records into its legacy database.

## Verification

Latest CI status for the current feature heads:
- RINGO Connect frontend TypeScript/Vite build: passed.
- RINGO Connect Edge Function type check: passed.
- RINGO Scraper backend tests: passed.
- RINGO Scraper frontend lint and production build: passed.

Scraper tests cover workspace A/B campaign isolation, run/result visibility, role restrictions, provider allowlisting, idempotent run creation, isolated discovery persistence, and approved import-acknowledgement replay handling.

Additional pre-production tests still needed include concurrent import retries, cancellation races, cross-workspace archive/run/import attempts, provider failure accounting, rate/concurrency controls, and a staging end-to-end run through the Edge Function.

## Production limitations and remaining gates

- Discovery currently runs through FastAPI in-process background tasks. A durable queue/worker, bounded concurrency, and robust retry/recovery are required before production-scale use.
- No Connect-specific person-enrichment provider/cache is active yet.
- Subscription entitlements, provider usage limits, and billing enforcement are not yet implemented.
- The existing Connect Supabase `prospecting_*` schema remains workspace-protected, but the current Prospecting UI talks to the Scraper-owned `connect_*` persistence through the Edge Function. Do not treat those two data stores as synchronized until a deliberate sync contract is implemented.
- The Edge Function secrets `CONNECT_INTEGRATION_SECRET`, `SCRAPER_API_URL`, and `CONNECT_ALLOWED_ORIGINS` have not been configured.
- The Edge Functions prefer Supabase's current `SUPABASE_PUBLISHABLE_KEYS` and `SUPABASE_SECRET_KEYS` environment values, with legacy JWT keys as a compatibility fallback. Opaque `sb_secret_*` keys are sent via `apikey` only; they must never be copied into `Authorization: Bearer`. The browser's signed-in user JWT remains the Authorization credential for user validation.
- No Edge Function or Scraper service has been deployed for this integration. The feature branches and pull requests still require review and merge.

## Safety boundaries

- The internal `Ringo-crm` repository, database, and deployment have not been modified.
- No production Scraper records, credentials, or secrets have been copied.
- No production deployment or secret configuration has been performed.
