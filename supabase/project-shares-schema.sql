-- Server-only share grants. Existing projects are private until their owner opts in.
create table public.studio_project_shares (
 owner text not null,
 project_id text not null,
 token text not null unique check (token ~ '^[a-f0-9]{64}$'),
 client_key text not null,
 include_other boolean not null default false,
 show_budget boolean not null default false,
 primary key (owner, project_id),
 foreign key (owner, project_id) references public.studio_projects(owner,id) on delete cascade
);
alter table public.studio_project_shares enable row level security;
revoke all on public.studio_project_shares from public, anon, authenticated;
grant select, insert, update, delete on public.studio_project_shares to service_role;
create policy "Server only" on public.studio_project_shares for all to service_role using (true) with check (true);

-- Prevent a link from following a project if it is reassigned to another client.
create function public.studio_share_revoke_on_client_change() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if (old.data->>'clientId') is distinct from (new.data->>'clientId')
 or ((new.data->>'clientId') is null and (old.data->>'client') is distinct from (new.data->>'client')) then
  delete from public.studio_project_shares where owner=old.owner and project_id=old.id;
 end if;
 return new;
end;
$$;
revoke all on function public.studio_share_revoke_on_client_change() from public, anon, authenticated;
grant execute on function public.studio_share_revoke_on_client_change() to service_role;
create trigger studio_share_client_changed after update of data on public.studio_projects
 for each row execute function public.studio_share_revoke_on_client_change();

-- The server supplies the authenticated owner. Lock against client reassignment and deletion.
create function public.studio_manage_project_share(
 p_owner text, p_project text, p_action text, p_token text default null,
 p_include_other boolean default false, p_show_budget boolean default false
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 project_data jsonb;
 identity_key text;
 grant_row public.studio_project_shares;
begin
 select data into project_data from public.studio_projects where owner=p_owner and id=p_project for update;
 if not found then return null; end if;
 identity_key:=coalesce('id:'||nullif(project_data->>'clientId',''),'name:'||(project_data->>'client'));
 if p_action='revoke' then
  delete from public.studio_project_shares where owner=p_owner and project_id=p_project;
  return jsonb_build_object('share',null);
 elsif p_action='save' then
  insert into public.studio_project_shares(owner,project_id,token,client_key,include_other,show_budget)
   values(p_owner,p_project,p_token,identity_key,p_include_other and identity_key like 'id:%',p_show_budget)
   on conflict(owner,project_id) do update set
   token=case when studio_project_shares.client_key=excluded.client_key then studio_project_shares.token else excluded.token end,
   client_key=excluded.client_key,include_other=excluded.include_other,show_budget=excluded.show_budget;
 elsif p_action<>'read' then
  return null;
 end if;
 select * into grant_row from public.studio_project_shares
 where owner=p_owner and project_id=p_project and client_key=identity_key;
 return jsonb_build_object('canIncludeOthers',identity_key like 'id:%','share',
  case when grant_row.token is null then null else jsonb_build_object(
   'token',grant_row.token,'includeOther',grant_row.include_other,'showBudget',grant_row.show_budget) end);
end;
$$;
revoke all on function public.studio_manage_project_share(text,text,text,text,boolean,boolean) from public, anon, authenticated;
grant execute on function public.studio_manage_project_share(text,text,text,text,boolean,boolean) to service_role;

-- A single read snapshot resolves the token, client scope, selected project, and optional budget.
-- Only the primary project's budget can be included. Linked budgets are returned only when
-- every member has the same saved client identity, irrespective of current delivery state.
create function public.studio_read_project_share(p_token text, p_project text default null)
returns jsonb language sql stable security invoker set search_path='' as $$
 with grant_scope as (
  select s.*, p.data as primary_data
  from public.studio_project_shares s join public.studio_projects p on p.owner=s.owner and p.id=s.project_id
  where s.token=p_token and s.client_key=coalesce('id:'||nullif(p.data->>'clientId',''),'name:'||(p.data->>'client'))
 ), visible as (
  select p.id,p.data from grant_scope g join public.studio_projects p on p.owner=g.owner
  where p.id=g.project_id or (g.include_other and g.client_key='id:'||nullif(p.data->>'clientId','') and nullif(p.data->>'deliveredAt','') is null)
 ), chosen as (
  select v.id,v.data from visible v cross join grant_scope g where v.id=coalesce(p_project,g.project_id)
 ), budget_link as (
  select l.budget_id from grant_scope g join public.studio_budget_links l on l.owner=g.owner and l.project_id=g.project_id
 ), allowed_budget as (
  select case when exists(select 1 from budget_link) then (
   select b.data from public.studio_shared_budgets b join budget_link l on b.id=l.budget_id
   where b.owner=g.owner and g.client_key like 'id:%' and not exists(
    select 1 from public.studio_budget_links m join public.studio_projects p on p.owner=m.owner and p.id=m.project_id
    where m.owner=g.owner and m.budget_id=b.id
    and ('id:'||nullif(p.data->>'clientId','')) is distinct from g.client_key
   )
  ) else (select b.data from public.studio_budgets b where b.owner=g.owner and b.id=g.project_id) end as data
  from grant_scope g cross join chosen c where g.show_budget and c.id=g.project_id
 )
 select jsonb_build_object(
  'primaryId',g.project_id,'includeOther',g.include_other,
  'project',c.data,
  'projects',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',data->>'name','type',data->>'type') order by data->>'name'),'[]'::jsonb) from visible),
  'budget',(select data from allowed_budget),
  'budgetRequested',g.show_budget and c.id=g.project_id,
  'linkedBudget',exists(select 1 from budget_link) and g.show_budget and c.id=g.project_id
 )
 from grant_scope g cross join chosen c;
$$;
revoke all on function public.studio_read_project_share(text,text) from public, anon, authenticated;
grant execute on function public.studio_read_project_share(text,text) to service_role;
