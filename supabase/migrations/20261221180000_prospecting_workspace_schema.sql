-- RINGO Connect workspace-scoped Prospecting foundation.
-- Applied to the dedicated RINGO Connect project on 2026-12-21.
-- The Scraper API remains disconnected until its own tenant boundary is implemented.

begin;

create unique index if not exists companies_workspace_id_id_unique
  on public.companies(workspace_id, id);
create unique index if not exists contacts_workspace_id_id_unique
  on public.contacts(workspace_id, id);

create table if not exists public.prospecting_campaigns (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 160),
  industry text not null check (char_length(trim(industry)) between 2 and 100),
  location text not null check (char_length(trim(location)) between 2 and 180),
  description text,
  targeting jsonb not null default '{}'::jsonb,
  providers text[] not null default '{}'::text[],
  status text not null default 'draft' check (status in ('draft','ready','archived')),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, id),
  check (cardinality(providers) <= 4),
  check (providers <@ array['Geoapify','Foursquare Places','OpenStreetMap / Overpass','Overture Maps']::text[])
);

create table if not exists public.prospecting_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  campaign_id uuid not null,
  status text not null default 'queued' check (status in ('queued','running','completed','failed','cancelled')),
  requested_limit integer not null check (requested_limit between 1 and 500),
  providers text[] not null,
  discovered_count integer not null default 0 check (discovered_count >= 0),
  new_count integer not null default 0 check (new_count >= 0),
  updated_count integer not null default 0 check (updated_count >= 0),
  error_summary text,
  requested_by uuid references auth.users(id) on delete set null,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  unique (workspace_id, id),
  foreign key (workspace_id, campaign_id) references public.prospecting_campaigns(workspace_id, id) on delete cascade,
  check (cardinality(providers) between 1 and 4),
  check (providers <@ array['Geoapify','Foursquare Places','OpenStreetMap / Overpass','Overture Maps']::text[])
);

create table if not exists public.prospecting_results (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  campaign_id uuid not null,
  run_id uuid not null,
  source_key text not null check (char_length(trim(source_key)) between 1 and 300),
  company_name text not null check (char_length(trim(company_name)) between 1 and 240),
  website text,
  domain text,
  industry text,
  location text,
  employee_range text,
  score integer check (score between 0 and 100),
  source_names text[] not null default '{}'::text[],
  decision_makers jsonb not null default '[]'::jsonb,
  firmographic_data jsonb not null default '{}'::jsonb,
  review_status text not null default 'pending' check (review_status in ('pending','approved','rejected','imported')),
  imported_company_id uuid,
  imported_contact_id uuid,
  created_at timestamptz not null default now(),
  unique (workspace_id, id),
  unique (workspace_id, campaign_id, source_key),
  foreign key (workspace_id, campaign_id) references public.prospecting_campaigns(workspace_id, id) on delete cascade,
  foreign key (workspace_id, run_id) references public.prospecting_runs(workspace_id, id) on delete cascade,
  foreign key (workspace_id, imported_company_id) references public.companies(workspace_id, id) on delete set null (imported_company_id),
  foreign key (workspace_id, imported_contact_id) references public.contacts(workspace_id, id) on delete set null (imported_contact_id)
);

create table if not exists public.prospecting_usage (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  run_id uuid,
  provider text,
  operation text not null,
  units integer not null default 1 check (units >= 0),
  idempotency_key text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (workspace_id, idempotency_key),
  foreign key (workspace_id, run_id) references public.prospecting_runs(workspace_id, id) on delete set null (run_id)
);

create index if not exists prospecting_campaigns_workspace_created_idx on public.prospecting_campaigns(workspace_id, created_at desc);
create index if not exists prospecting_runs_workspace_created_idx on public.prospecting_runs(workspace_id, created_at desc);
create index if not exists prospecting_results_workspace_run_idx on public.prospecting_results(workspace_id, run_id, created_at desc);
create index if not exists prospecting_results_workspace_review_idx on public.prospecting_results(workspace_id, review_status);
create index if not exists prospecting_usage_workspace_created_idx on public.prospecting_usage(workspace_id, created_at desc);

drop trigger if exists set_updated_at_prospecting_campaigns on public.prospecting_campaigns;
create trigger set_updated_at_prospecting_campaigns before update on public.prospecting_campaigns
for each row execute procedure public.set_updated_at();
drop trigger if exists prevent_workspace_reassignment_prospecting_campaigns on public.prospecting_campaigns;
create trigger prevent_workspace_reassignment_prospecting_campaigns before update on public.prospecting_campaigns
for each row execute procedure public.prevent_workspace_reassignment();

alter table public.prospecting_campaigns enable row level security;
alter table public.prospecting_runs enable row level security;
alter table public.prospecting_results enable row level security;
alter table public.prospecting_usage enable row level security;

drop policy if exists connect_prospecting_campaigns_select on public.prospecting_campaigns;
create policy connect_prospecting_campaigns_select on public.prospecting_campaigns for select to authenticated
using (private.current_user_is_workspace_member(workspace_id));
drop policy if exists connect_prospecting_campaigns_insert on public.prospecting_campaigns;
create policy connect_prospecting_campaigns_insert on public.prospecting_campaigns for insert to authenticated
with check (private.current_user_is_workspace_member(workspace_id) and created_by = auth.uid());
drop policy if exists connect_prospecting_campaigns_update on public.prospecting_campaigns;
create policy connect_prospecting_campaigns_update on public.prospecting_campaigns for update to authenticated
using (private.current_user_is_workspace_member(workspace_id))
with check (private.current_user_is_workspace_member(workspace_id));
drop policy if exists connect_prospecting_campaigns_delete on public.prospecting_campaigns;
create policy connect_prospecting_campaigns_delete on public.prospecting_campaigns for delete to authenticated
using (private.current_user_has_workspace_role(workspace_id, array['owner','admin']::public.workspace_role[]));

drop policy if exists connect_prospecting_runs_select on public.prospecting_runs;
create policy connect_prospecting_runs_select on public.prospecting_runs for select to authenticated
using (private.current_user_is_workspace_member(workspace_id));
drop policy if exists connect_prospecting_results_select on public.prospecting_results;
create policy connect_prospecting_results_select on public.prospecting_results for select to authenticated
using (private.current_user_is_workspace_member(workspace_id));
drop policy if exists connect_prospecting_usage_select_admin on public.prospecting_usage;
create policy connect_prospecting_usage_select_admin on public.prospecting_usage for select to authenticated
using (private.current_user_has_workspace_role(workspace_id, array['owner','admin']::public.workspace_role[]));

revoke all on public.prospecting_campaigns, public.prospecting_runs, public.prospecting_results, public.prospecting_usage from anon;
grant select, insert, update, delete on public.prospecting_campaigns to authenticated;
grant select on public.prospecting_runs, public.prospecting_results to authenticated;
grant select on public.prospecting_usage to authenticated;
grant all on public.prospecting_campaigns, public.prospecting_runs, public.prospecting_results, public.prospecting_usage to service_role;

comment on table public.prospecting_campaigns is 'Workspace-owned prospecting campaign definitions and explicit provider selections.';
comment on table public.prospecting_runs is 'Server-created, workspace-scoped execution records for prospecting campaigns.';
comment on table public.prospecting_results is 'Curated workspace-scoped prospecting results; raw provider payloads are not stored.';
comment on table public.prospecting_usage is 'Server-written usage ledger; readable only by workspace owners and admins.';

commit;
