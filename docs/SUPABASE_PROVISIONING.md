# RINGO Connect — Supabase Provisioning Record

**Date:** 2026-12-04
**New Supabase account:** FrontDesk AI
**Project:** RINGO Connect — ref `frkatpstmbasxkeemxgq`
**Region:** ap-northeast-1 (Tokyo) — selected via "Auto"
**Status:** ✅ Provisioned and verified

## Project URL
- Base: `https://frkatpstmbasxkeemxgq.supabase.co`
- Dashboard: `https://supabase.com/dashboard/project/frkatpstmbasxkeemxgq`

## Admin Account
- **Email:** `tiger.ahsamuddin.a@gmail.com`
- **Password:** `Haiderabad11`
- **Role:** Workspace owner (workspace "Ringo HQ", slug `ringo-hq`)
- **User ID:** `72e2ef38-e93d-47f0-8460-6ee381d3125d`
- **Workspace ID:** `1e1ed9cd-03cb-4774-a300-462b63c0f503`

## Applied Migrations
1. `20261221150000_initial_tenant_schema.sql` — core CRM tables, triggers, RLS
2. `20261221160000_workspace_team_management.sql` — private schema, helper functions, team RLS
   - **Note:** renamed from `20261221210000_workspace_team_management.sql` to fix dependency order (team management must apply before prospecting, which references its `private.*` functions). Also fixed a `$$` dollar-quote bug in the original file (`as $` → `as $$`) and added the missing `private.current_user_has_workspace_role` function.
3. `20261221180000_prospecting_workspace_schema.sql` — prospecting tables + RLS
4. `20261221203000_workspace_activity_automation.sql` — activity timeline triggers

## Deployed Edge Functions
- `scraper-integration` — ✅ ACTIVE
- `workspace-team` — ✅ ACTIVE

## Edge Function Secrets (project-level)
- `CONNECT_INTEGRATION_SECRET` — set (generated, 43 chars)
- `SCRAPER_API_URL` — `https://api.ringooutbound.com`
- `CONNECT_ALLOWED_ORIGINS` — `http://localhost:5173` (update after Vercel deploy to include the production origin)

## Verification
- ✅ Sign-in with admin credentials returns token
- ✅ Profile query (what `fetchProfile` does) returns 200
- ✅ Workspace membership query returns owner role

## Frontend (Vercel) — TODO
Set these env vars on the Vercel project:
- `VITE_SUPABASE_URL=https://frkatpstmbasxkeemxgq.supabase.co`
- `VITE_SUPABASE_ANON_KEY=<anon key from dashboard>`

**Only the anon key — never the service-role key in VITE_ vars.**

## Prospecting Status
Prospecting integration is **not live**. Per handoff rules, it must not run until
Scraper-side workspace scoping + cross-tenant tests exist. The Edge Function and
secrets are configured, but the feature stays gated.
