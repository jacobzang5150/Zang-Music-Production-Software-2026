-- Existing links never gain access to past projects without the owner's approval.
alter table public.studio_project_shares add column include_past boolean not null default false;

-- Versioned so the preceding production build can still manage its existing links.
create function public.studio_manage_project_share_v2(
 p_owner text, p_project text, p_action text, p_token text default null,
 p_include_other boolean default false, p_show_budget boolean default false, p_include_past boolean default false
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
  insert into public.studio_project_shares(owner,project_id,token,client_key,include_other,show_budget,include_past)
   values(p_owner,p_project,p_token,identity_key,p_include_other and identity_key like 'id:%',p_show_budget,p_include_past and p_include_other and identity_key like 'id:%')
   on conflict(owner,project_id) do update set
   token=case when studio_project_shares.client_key=excluded.client_key then studio_project_shares.token else excluded.token end,
   client_key=excluded.client_key,include_other=excluded.include_other,show_budget=excluded.show_budget,include_past=excluded.include_past;
 elsif p_action<>'read' then
  return null;
 end if;
 select * into grant_row from public.studio_project_shares
 where owner=p_owner and project_id=p_project and client_key=identity_key;
 return jsonb_build_object('canIncludeOthers',identity_key like 'id:%','share',
  case when grant_row.token is null then null else jsonb_build_object(
   'token',grant_row.token,'includeOther',grant_row.include_other,'showBudget',grant_row.show_budget,'includePast',grant_row.include_past) end);
end;
$$;
revoke all on function public.studio_manage_project_share_v2(text,text,text,text,boolean,boolean,boolean) from public, anon, authenticated;
grant execute on function public.studio_manage_project_share_v2(text,text,text,text,boolean,boolean,boolean) to service_role;

create or replace function public.studio_read_project_share(p_token text, p_project text default null)
returns jsonb language sql stable security invoker set search_path='' as $$
 with grant_scope as (
  select s.*, p.data as primary_data
  from public.studio_project_shares s join public.studio_projects p on p.owner=s.owner and p.id=s.project_id
  where s.token=p_token and s.client_key=coalesce('id:'||nullif(p.data->>'clientId',''),'name:'||(p.data->>'client'))
 ), visible as (
  select p.id,p.data from grant_scope g join public.studio_projects p on p.owner=g.owner
  where p.id=g.project_id or (g.include_other and g.client_key='id:'||nullif(p.data->>'clientId','') and (g.include_past or nullif(p.data->>'deliveredAt','') is null))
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
  'projects',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',data->>'name','type',data->>'type','delivered',nullif(data->>'deliveredAt','') is not null) order by data->>'name'),'[]'::jsonb) from visible),
  'budget',(select data from allowed_budget),
  'budgetRequested',g.show_budget and c.id=g.project_id,
  'linkedBudget',exists(select 1 from budget_link) and g.show_budget and c.id=g.project_id
 )
 from grant_scope g cross join chosen c;
$$;
revoke all on function public.studio_read_project_share(text,text) from public, anon, authenticated;
grant execute on function public.studio_read_project_share(text,text) to service_role;
