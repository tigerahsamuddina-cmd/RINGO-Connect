-- Team management uses a trusted Edge Function for all membership writes.
-- Keep display-name/email reads limited to people who share a workspace.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.current_user_is_workspace_member(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members wm
    where wm.workspace_id = p_workspace_id
      and wm.user_id = auth.uid()
  );
$$;

revoke all on function private.current_user_is_workspace_member(uuid) from public, anon;
grant execute on function private.current_user_is_workspace_member(uuid) to authenticated;

create or replace function private.current_user_has_workspace_role(
  p_workspace_id uuid,
  p_allowed_roles public.workspace_role[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members wm
    where wm.workspace_id = p_workspace_id
      and wm.user_id = auth.uid()
      and wm.role = any(p_allowed_roles)
  );
$$;

revoke all on function private.current_user_has_workspace_role(uuid, public.workspace_role[]) from public, anon;
grant execute on function private.current_user_has_workspace_role(uuid, public.workspace_role[]) to authenticated;

drop policy if exists connect_profiles_select_workspace_members on public.profiles;
create policy connect_profiles_select_workspace_members
on public.profiles
for select
to authenticated
using (
  id = auth.uid()
  or exists (
    select 1
    from public.workspace_members wm
    where wm.user_id = profiles.id
      and private.current_user_is_workspace_member(wm.workspace_id)
  )
);

-- Membership changes are restricted to the trusted Edge Function using the service role.
-- Authenticated app clients may read memberships within their workspace, but cannot
-- insert, update, or delete membership rows directly.
revoke insert, update, delete on table public.workspace_members from anon, authenticated;
grant select on table public.workspace_members to authenticated;
