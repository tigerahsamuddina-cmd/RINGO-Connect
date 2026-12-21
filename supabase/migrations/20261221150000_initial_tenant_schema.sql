-- RINGO Connect initial tenant-aware SaaS schema
-- This migration is exclusively for the new RINGO Connect Supabase project.

create extension if not exists pgcrypto;

do $$ begin
  create type public.workspace_role as enum ('owner', 'admin', 'manager', 'member');
exception when duplicate_object then null; end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 80),
  slug text not null unique,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.workspace_role not null default 'member',
  joined_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 180),
  website text,
  industry text,
  location text,
  description text,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, name)
);

create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  company_id uuid references public.companies(id) on delete set null,
  first_name text not null,
  last_name text not null,
  email text,
  phone text,
  title text,
  lifecycle_stage text not null default 'lead' check (lifecycle_stage in ('lead','prospect','customer','inactive')),
  source text,
  notes text,
  owner_id uuid references auth.users(id) on delete set null,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists contacts_workspace_email_unique
  on public.contacts (workspace_id, lower(email))
  where email is not null and trim(email) <> '';

create table if not exists public.deals (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  company_id uuid references public.companies(id) on delete set null,
  contact_id uuid references public.contacts(id) on delete set null,
  title text not null check (char_length(trim(title)) between 1 and 180),
  stage text not null default 'qualification' check (stage in ('qualification','proposal','negotiation','won','lost')),
  amount numeric(14,2) not null default 0 check (amount >= 0),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  expected_close_date date,
  owner_id uuid references auth.users(id) on delete set null,
  notes text,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 180),
  description text,
  status text not null default 'open' check (status in ('open','in_progress','done','cancelled')),
  priority text not null default 'medium' check (priority in ('low','medium','high')),
  due_at timestamptz,
  assigned_to uuid references auth.users(id) on delete set null,
  related_contact_id uuid references public.contacts(id) on delete set null,
  related_company_id uuid references public.companies(id) on delete set null,
  related_deal_id uuid references public.deals(id) on delete set null,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  activity_type text not null,
  summary text not null,
  contact_id uuid references public.contacts(id) on delete set null,
  company_id uuid references public.companies(id) on delete set null,
  deal_id uuid references public.deals(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists workspace_members_user_idx on public.workspace_members(user_id);
create index if not exists companies_workspace_created_idx on public.companies(workspace_id, created_at desc);
create index if not exists contacts_workspace_created_idx on public.contacts(workspace_id, created_at desc);
create index if not exists contacts_company_idx on public.contacts(company_id);
create index if not exists deals_workspace_stage_idx on public.deals(workspace_id, stage);
create index if not exists tasks_workspace_due_idx on public.tasks(workspace_id, due_at);
create index if not exists activities_workspace_created_idx on public.activities(workspace_id, created_at desc);

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.prevent_workspace_reassignment()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.workspace_id is distinct from old.workspace_id then
    raise exception 'A record cannot be moved between workspaces';
  end if;
  if new.created_by is distinct from old.created_by then
    raise exception 'Record creator cannot be changed';
  end if;
  return new;
end;
$$;

create or replace function public.validate_workspace_record_links()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.created_by is distinct from old.created_by then
    raise exception 'Record creator cannot be changed';
  end if;

  if tg_table_name = 'contacts' then
    if new.company_id is not null and not exists (
      select 1 from public.companies c
      where c.id = new.company_id and c.workspace_id = new.workspace_id
    ) then
      raise exception 'The selected company must belong to this workspace';
    end if;
    if new.owner_id is not null and not exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = new.workspace_id and wm.user_id = new.owner_id
    ) then
      raise exception 'The contact owner must be a member of this workspace';
    end if;
  elsif tg_table_name = 'deals' then
    if new.company_id is not null and not exists (
      select 1 from public.companies c
      where c.id = new.company_id and c.workspace_id = new.workspace_id
    ) then
      raise exception 'The selected company must belong to this workspace';
    end if;
    if new.contact_id is not null and not exists (
      select 1 from public.contacts c
      where c.id = new.contact_id and c.workspace_id = new.workspace_id
    ) then
      raise exception 'The selected contact must belong to this workspace';
    end if;
    if new.owner_id is not null and not exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = new.workspace_id and wm.user_id = new.owner_id
    ) then
      raise exception 'The deal owner must be a member of this workspace';
    end if;
  elsif tg_table_name = 'tasks' then
    if new.related_contact_id is not null and not exists (
      select 1 from public.contacts c
      where c.id = new.related_contact_id and c.workspace_id = new.workspace_id
    ) then
      raise exception 'The related contact must belong to this workspace';
    end if;
    if new.related_company_id is not null and not exists (
      select 1 from public.companies c
      where c.id = new.related_company_id and c.workspace_id = new.workspace_id
    ) then
      raise exception 'The related company must belong to this workspace';
    end if;
    if new.related_deal_id is not null and not exists (
      select 1 from public.deals d
      where d.id = new.related_deal_id and d.workspace_id = new.workspace_id
    ) then
      raise exception 'The related deal must belong to this workspace';
    end if;
    if new.assigned_to is not null and not exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = new.workspace_id and wm.user_id = new.assigned_to
    ) then
      raise exception 'The assignee must be a member of this workspace';
    end if;
  elsif tg_table_name = 'activities' then
    if new.contact_id is not null and not exists (
      select 1 from public.contacts c
      where c.id = new.contact_id and c.workspace_id = new.workspace_id
    ) then
      raise exception 'The activity contact must belong to this workspace';
    end if;
    if new.company_id is not null and not exists (
      select 1 from public.companies c
      where c.id = new.company_id and c.workspace_id = new.workspace_id
    ) then
      raise exception 'The activity company must belong to this workspace';
    end if;
    if new.deal_id is not null and not exists (
      select 1 from public.deals d
      where d.id = new.deal_id and d.workspace_id = new.workspace_id
    ) then
      raise exception 'The activity deal must belong to this workspace';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.current_user_is_workspace_member(p_workspace_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.workspace_members wm
    where wm.workspace_id = p_workspace_id
      and wm.user_id = auth.uid()
  );
$$;

create or replace function public.current_user_has_workspace_role(
  p_workspace_id uuid,
  p_allowed_roles public.workspace_role[]
)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.workspace_members wm
    where wm.workspace_id = p_workspace_id
      and wm.user_id = auth.uid()
      and wm.role = any(p_allowed_roles)
  );
$$;

revoke all on function public.current_user_is_workspace_member(uuid) from public, anon;
revoke all on function public.current_user_has_workspace_role(uuid, public.workspace_role[]) from public, anon;
grant execute on function public.current_user_is_workspace_member(uuid) to authenticated;
grant execute on function public.current_user_has_workspace_role(uuid, public.workspace_role[]) to authenticated;

create or replace function public.create_workspace(p_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_workspace_id uuid;
  v_slug text;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;
  if p_name is null or char_length(trim(p_name)) < 2 or char_length(trim(p_name)) > 80 then
    raise exception 'Workspace name must be between 2 and 80 characters';
  end if;

  v_slug := trim(both '-' from regexp_replace(lower(trim(p_name)), '[^a-z0-9]+', '-', 'g'));
  if v_slug = '' then v_slug := 'workspace'; end if;
  v_slug := left(v_slug, 42) || '-' || substr(encode(gen_random_bytes(6), 'hex'), 1, 10);

  insert into public.workspaces (name, slug, created_by)
  values (trim(p_name), v_slug, v_user_id)
  returning id into v_workspace_id;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_workspace_id, v_user_id, 'owner');

  return v_workspace_id;
end;
$$;

revoke all on function public.create_workspace(text) from public, anon;
grant execute on function public.create_workspace(text) to authenticated;

create or replace function public.handle_new_connect_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    coalesce(new.email, '')
  )
  on conflict (id) do update
    set email = excluded.email,
        full_name = case when excluded.full_name <> '' then excluded.full_name else public.profiles.full_name end;
  return new;
end;
$$;

drop trigger if exists on_connect_auth_user_created on auth.users;
create trigger on_connect_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_connect_user();

create or replace function public.prevent_workspace_member_owner_changes()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'DELETE' and old.role = 'owner' then
    raise exception 'The workspace owner cannot be removed directly';
  end if;
  if tg_op = 'UPDATE' and old.role = 'owner' and new.role <> 'owner' then
    raise exception 'The workspace owner role cannot be changed directly';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_connect_workspace_owner on public.workspace_members;
create trigger protect_connect_workspace_owner
before update or delete on public.workspace_members
for each row execute procedure public.prevent_workspace_member_owner_changes();

do $$
declare
  t text;
begin
  foreach t in array array['companies','contacts','deals','tasks'] loop
    execute format('drop trigger if exists %I on public.%I', 'set_updated_at_' || t, t);
    execute format('create trigger %I before update on public.%I for each row execute procedure public.set_updated_at()', 'set_updated_at_' || t, t);
    execute format('drop trigger if exists %I on public.%I', 'prevent_workspace_reassignment_' || t, t);
    execute format('create trigger %I before update on public.%I for each row execute procedure public.prevent_workspace_reassignment()', 'prevent_workspace_reassignment_' || t, t);
  end loop;
end;
$$;

drop trigger if exists validate_connect_contacts_scope on public.contacts;
create trigger validate_connect_contacts_scope before insert or update on public.contacts
for each row execute procedure public.validate_workspace_record_links();

drop trigger if exists validate_connect_deals_scope on public.deals;
create trigger validate_connect_deals_scope before insert or update on public.deals
for each row execute procedure public.validate_workspace_record_links();

drop trigger if exists validate_connect_tasks_scope on public.tasks;
create trigger validate_connect_tasks_scope before insert or update on public.tasks
for each row execute procedure public.validate_workspace_record_links();

drop trigger if exists validate_connect_activities_scope on public.activities;
create trigger validate_connect_activities_scope before insert or update on public.activities
for each row execute procedure public.validate_workspace_record_links();

revoke all on function public.validate_workspace_record_links() from public, anon;
revoke all on function public.prevent_workspace_member_owner_changes() from public, anon;
revoke all on function public.handle_new_connect_user() from public, anon;

drop trigger if exists set_updated_at_workspaces on public.workspaces;
create trigger set_updated_at_workspaces before update on public.workspaces
for each row execute procedure public.set_updated_at();

drop trigger if exists set_updated_at_profiles on public.profiles;
create trigger set_updated_at_profiles before update on public.profiles
for each row execute procedure public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.companies enable row level security;
alter table public.contacts enable row level security;
alter table public.deals enable row level security;
alter table public.tasks enable row level security;
alter table public.activities enable row level security;

drop policy if exists "connect_profiles_select_self" on public.profiles;
create policy "connect_profiles_select_self" on public.profiles
for select to authenticated using (id = auth.uid());

drop policy if exists "connect_profiles_update_self" on public.profiles;
create policy "connect_profiles_update_self" on public.profiles
for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "connect_workspaces_select_member" on public.workspaces;
create policy "connect_workspaces_select_member" on public.workspaces
for select to authenticated using (public.current_user_is_workspace_member(id));

drop policy if exists "connect_workspaces_update_admin" on public.workspaces;
create policy "connect_workspaces_update_admin" on public.workspaces
for update to authenticated
using (public.current_user_has_workspace_role(id, array['owner','admin']::public.workspace_role[]))
with check (public.current_user_has_workspace_role(id, array['owner','admin']::public.workspace_role[]));

drop policy if exists "connect_members_select_same_workspace" on public.workspace_members;
create policy "connect_members_select_same_workspace" on public.workspace_members
for select to authenticated using (public.current_user_is_workspace_member(workspace_id));

do $$
declare
  t text;
begin
  foreach t in array array['companies','contacts','deals','tasks'] loop
    execute format('drop policy if exists %I on public.%I', 'connect_' || t || '_select', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.current_user_is_workspace_member(workspace_id))', 'connect_' || t || '_select', t);
    execute format('drop policy if exists %I on public.%I', 'connect_' || t || '_insert', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.current_user_is_workspace_member(workspace_id) and created_by = auth.uid())', 'connect_' || t || '_insert', t);
    execute format('drop policy if exists %I on public.%I', 'connect_' || t || '_update', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.current_user_is_workspace_member(workspace_id)) with check (public.current_user_is_workspace_member(workspace_id))', 'connect_' || t || '_update', t);
    execute format('drop policy if exists %I on public.%I', 'connect_' || t || '_delete', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.current_user_has_workspace_role(workspace_id, array[''owner'',''admin'']::public.workspace_role[]))', 'connect_' || t || '_delete', t);
  end loop;
end;
$$;

drop policy if exists "connect_activities_select_member" on public.activities;
create policy "connect_activities_select_member" on public.activities
for select to authenticated using (public.current_user_is_workspace_member(workspace_id));

drop policy if exists "connect_activities_insert_member" on public.activities;
create policy "connect_activities_insert_member" on public.activities
for insert to authenticated with check (public.current_user_is_workspace_member(workspace_id) and actor_id = auth.uid());

revoke all on public.profiles, public.workspaces, public.workspace_members, public.companies, public.contacts, public.deals, public.tasks, public.activities from anon;
grant select, update on public.profiles to authenticated;
grant select, update on public.workspaces to authenticated;
grant select on public.workspace_members to authenticated;
grant select, insert, update, delete on public.companies, public.contacts, public.deals, public.tasks to authenticated;
grant select, insert on public.activities to authenticated;

comment on table public.workspaces is 'Tenant root. A separate workspace represents each customer business.';
comment on table public.workspace_members is 'Membership and role assignments for each tenant workspace.';
comment on table public.activities is 'Append-only activity history scoped to a workspace.';
