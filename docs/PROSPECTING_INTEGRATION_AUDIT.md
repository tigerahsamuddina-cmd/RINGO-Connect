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

## Safety boundaries

- The internal CRM repository, database, and deployment were not modified.
- The current Scraper database, credentials, and deployment were not modified.
- No production records or secrets were copied.
- This audit is based on source inspection; the Scraper has not yet been modified or deployed for multi-tenancy.
