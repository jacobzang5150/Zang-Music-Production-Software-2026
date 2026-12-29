-- Include actual linked budget project membership only when the budget is authorized.
-- The existing token, client scope, and budget permission checks are unchanged.
create or replace function public.studio_read_project_share(p_token text, p_project text default null)
returns jsonb language sql stable security invoker set search_path='' as $$
 with grant_scope as (
  select s.*, p.data as primary_data
  from public.studio_project_shares s join public.studio_projects p on p.owner=s.owner and p.id=s.project_id
  where s.token=p_token and s.client_key=coalesce('id:'||nullif(p.data->>'clientId',''),'name:'||(p.data->>'client'))
 ), visible as (
  select p.id,p.data from grant_scope g join public.studio_projects p on p.owner=g.owner
  where p.id=g.project_id or (g.client_key='id:'||nullif(p.data->>'clientId','') )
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
  'primaryId',g.project_id,'includeOther',g.client_key like 'id:%','canBrowseClient',g.client_key like 'id:%',
  'project',c.data,
  'projects',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',data->>'name','type',data->>'type','delivered',nullif(data->>'deliveredAt','') is not null) order by data->>'name'),'[]'::jsonb) from visible),
  'budget',(select data from allowed_budget),
  'budgetProjectIds',case when exists(select 1 from allowed_budget where data is not null) then (
   select coalesce(jsonb_agg(v.id order by v.data->>'name',v.id),'[]'::jsonb)
   from visible v
   join public.studio_budget_links m on m.owner=g.owner and m.project_id=v.id
   join budget_link l on l.budget_id=m.budget_id
  ) else '[]'::jsonb end,
  'budgetRequested',g.show_budget and c.id=g.project_id,
  'linkedBudget',exists(select 1 from budget_link) and g.show_budget and c.id=g.project_id
 )
 from grant_scope g cross join chosen c;
$$;
revoke all on function public.studio_read_project_share(text,text) from public, anon, authenticated;
grant execute on function public.studio_read_project_share(text,text) to service_role;
