# RINGO Connect

Commercial CRM SaaS by RINGO.

## Product boundary

RINGO Connect is a separate commercial product. It must use its own Supabase project and database. It must never connect to the internal RINGO CRM project or reuse internal production credentials.

## Stack

- React + TypeScript + Vite
- Supabase Auth and PostgreSQL
- PostgreSQL Row Level Security (RLS) for tenant isolation

## Product architecture

- Company workspaces (tenants)
- Workspace membership and role-based permissions
- Tenant-scoped CRM records
- Separate owner/admin, manager, and member capabilities
- Subscription and billing integration (later phase)

## Security rules

- Every tenant-owned table must have RLS enabled and tested.
- Never rely on frontend filtering for tenant isolation.
- Never expose Supabase service-role credentials in browser code.
- Never import real internal RINGO CRM users, leads, calls, or client data.
- Verify authorization server-side on every privileged operation.

## Development status

Repository bootstrap only. The commercial schema and application implementation are being designed separately from the internal CRM.

## Environment

Copy `.env.example` to `.env.local` and configure the RINGO Connect project URL and publishable key. Never commit environment files or secrets.
