-- Automatically maintain the workspace activity timeline for core CRM events.
create or replace function private.connect_log_record_activity()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  row_data jsonb;
  old_data jsonb;
  event_type text;
  event_summary text;
  v_workspace_id uuid;
  v_actor_id uuid;
  v_contact_id uuid;
  v_company_id uuid;
  v_deal_id uuid;
  record_label text;
begin
  row_data := to_jsonb(NEW);
  old_data := case when TG_OP = 'UPDATE' then to_jsonb(OLD) else '{}'::jsonb end;
  v_workspace_id := (row_data->>'workspace_id')::uuid;
  v_actor_id := coalesce(auth.uid(), nullif(row_data->>'created_by', '')::uuid);

  if TG_TABLE_NAME = 'companies' then
    record_label := coalesce(nullif(row_data->>'name', ''), 'Company');
    if TG_OP <> 'INSERT' then return NEW; end if;
    event_type := 'company_created';
    event_summary := 'Company added: ' || record_label;
    v_company_id := (row_data->>'id')::uuid;

  elsif TG_TABLE_NAME = 'contacts' then
    record_label := trim(coalesce(row_data->>'first_name', '') || ' ' || coalesce(row_data->>'last_name', ''));
    if TG_OP = 'INSERT' then
      event_type := 'contact_created';
      event_summary := 'Contact added: ' || coalesce(nullif(record_label, ''), 'Contact');
    elsif old_data->>'lifecycle_stage' is distinct from row_data->>'lifecycle_stage' then
      event_type := 'contact_stage_changed';
      event_summary := 'Contact stage changed to ' || coalesce(row_data->>'lifecycle_stage', 'unknown') || ': ' || coalesce(nullif(record_label, ''), 'Contact');
    else
      return NEW;
    end if;
    v_contact_id := (row_data->>'id')::uuid;
    v_company_id := nullif(row_data->>'company_id', '')::uuid;

  elsif TG_TABLE_NAME = 'deals' then
    record_label := coalesce(nullif(row_data->>'title', ''), 'Deal');
    if TG_OP = 'INSERT' then
      event_type := 'deal_created';
      event_summary := 'Deal created: ' || record_label;
    elsif old_data->>'stage' is distinct from row_data->>'stage' then
      event_type := 'deal_stage_changed';
      event_summary := 'Deal moved to ' || coalesce(row_data->>'stage', 'unknown') || ': ' || record_label;
    else
      return NEW;
    end if;
    v_deal_id := (row_data->>'id')::uuid;
    v_company_id := nullif(row_data->>'company_id', '')::uuid;
    v_contact_id := nullif(row_data->>'contact_id', '')::uuid;

  elsif TG_TABLE_NAME = 'tasks' then
    record_label := coalesce(nullif(row_data->>'title', ''), 'Task');
    if TG_OP = 'INSERT' then
      event_type := 'task_created';
      event_summary := 'Task created: ' || record_label;
    elsif old_data->>'status' is distinct from row_data->>'status' then
      event_type := 'task_status_changed';
      event_summary := 'Task status changed to ' || coalesce(row_data->>'status', 'unknown') || ': ' || record_label;
    else
      return NEW;
    end if;
    v_contact_id := nullif(row_data->>'related_contact_id', '')::uuid;
    v_company_id := nullif(row_data->>'related_company_id', '')::uuid;
    v_deal_id := nullif(row_data->>'related_deal_id', '')::uuid;
  else
    return NEW;
  end if;

  insert into public.activities (workspace_id, actor_id, activity_type, summary, contact_id, company_id, deal_id)
  values (v_workspace_id, v_actor_id, event_type, event_summary, v_contact_id, v_company_id, v_deal_id);
  return NEW;
end;
$$;

revoke all on function private.connect_log_record_activity() from public;

drop trigger if exists connect_activity_companies on public.companies;
create trigger connect_activity_companies after insert on public.companies
for each row execute function private.connect_log_record_activity();

drop trigger if exists connect_activity_contacts on public.contacts;
create trigger connect_activity_contacts after insert or update of lifecycle_stage on public.contacts
for each row execute function private.connect_log_record_activity();

drop trigger if exists connect_activity_deals on public.deals;
create trigger connect_activity_deals after insert or update of stage on public.deals
for each row execute function private.connect_log_record_activity();

drop trigger if exists connect_activity_tasks on public.tasks;
create trigger connect_activity_tasks after insert or update of status on public.tasks
for each row execute function private.connect_log_record_activity();
