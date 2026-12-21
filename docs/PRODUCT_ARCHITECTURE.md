# RINGO Connect product architecture

## Product direction

RINGO Connect is the commercial, multi-tenant sales workspace. Prospecting is a first-class module alongside CRM and sales management.

The intended navigation is:
- Overview
- Prospecting
- Companies
- Contacts
- Deals
- Tasks
- Activities
- Team
- Settings

## Design system

The internal RINGO CRM is the visual reference only. Match its navy rail, emerald active states, restrained gold accents, light/dark surface treatment, typography hierarchy, rounded cards, compact data tables, form controls, and responsive behavior. Do not modify or deploy the internal CRM repository as part of RINGO Connect work.

## Service boundaries

Keep the proven RINGO Scraper FastAPI engine independently deployable. RINGO Connect owns the customer-facing application, workspace identity, billing/usage entitlements, and CRM records. Prospecting requests go through a server-side integration layer to the Scraper API; browser clients must never receive Scraper service credentials or provider API keys.

The integration must use:
- A verified RINGO Connect user session.
- A workspace membership check for every campaign operation.
- A workspace-scoped campaign owner and usage ledger.
- Server-to-server credentials stored only in deployment secrets.
- Idempotent import operations keyed by workspace and source record.
- Explicit provider selection per campaign, never an implicit run of every provider.

## Tenant data model

The RINGO Connect Supabase project is separate from the internal CRM. Workspace-owned tables include companies, contacts, deals, tasks, activities, and future prospecting campaigns/results. All tenant-owned rows must carry workspace_id and be protected by RLS. Cross-workspace foreign-key references must be rejected, not merely hidden in the UI.

## Prospecting integration phases

1. Define a tenant-aware API contract and campaign lifecycle.
2. Add workspace-scoped campaign, provider selection, run, result, and usage tables.
3. Add server-side proxy/auth between Connect and the Scraper service.
4. Add Prospecting UI using the CRM visual system.
5. Implement reviewed, deduplicated import into companies and contacts.
6. Add plan limits, usage metering, audit events, and abuse protections.
7. Add integration tests proving cross-tenant access is denied.

## Security constraints

- Never copy production customer data from the internal CRM or existing Scraper database into Connect.
- Never put service-role keys, provider keys, or scraper internal credentials in Vite client variables.
- Do not trust workspace_id supplied by the browser without validating membership.
- Validate company/contact relationships belong to the same workspace.
- Keep raw provider responses and personal data retention bounded and documented.
- Make provider availability and cost visible before running campaigns.

## Scraper integration audit (21 December 2026)

The current Scraper API was inspected read-only on `feat/discovery-engine-v2`. It is a standalone FastAPI service with its own cookie-backed user/session model and CSRF validation. Its campaign and lead records are currently global to that Scraper installation: the campaign model has no Connect workspace identifier, and campaign list/create/read/update/run endpoints do not enforce a Connect workspace boundary. Provider selection is already supported in discovery requests, which is a useful capability to preserve.

This means the existing Scraper API must **not** be exposed directly to Connect workspaces yet. A normal authenticated Scraper session is not equivalent to a verified Connect workspace membership, and forwarding a campaign ID alone would create an insecure cross-tenant boundary.

### Required integration work before live runs

1. Add a dedicated server-to-server integration identity and signed, short-lived workspace-scoped authorization context. Do not reuse a browser session cookie as service authentication.
2. Make campaign, run, lead/result, and usage ownership explicit in the Scraper persistence layer, or create a separately isolated integration data path. Every read, update, delete, and run must verify the same workspace scope.
3. Keep Connect as the authority for workspace membership and plan entitlements. The Scraper service must validate the signed context and reject expired, replayed, or mismatched workspace claims.
4. Keep provider credentials server-side. The user chooses the allowed providers in the campaign UI; the server validates the selection against plan limits and provider availability.
5. Import reviewed results through an idempotent Connect endpoint. A source record must not be imported twice into the same workspace.
6. Add automated tests for two workspaces attempting to read, edit, run, or import one another's campaigns and results.

### Current safety decision

No production Scraper data, credentials, schema, or deployment was changed during this audit. The existing Scraper remains independently deployable. The Connect Prospecting screen should not offer a live-run action until the workspace-scoped service contract and isolation tests are implemented.
