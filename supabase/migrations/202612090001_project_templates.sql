create table public.rr_project_templates (
 owner uuid not null references auth.users(id) on delete cascade,
 kind text not null check (kind in ('project','overdub')),
 name text not null check (length(name) between 1 and 80),
 model jsonb not null check (jsonb_typeof(model) = 'object'),
 primary key (owner,kind,name)
);
alter table public.rr_project_templates enable row level security;
create policy own_project_templates on public.rr_project_templates
 for all to authenticated
 using (owner = (select auth.uid()) and (select public.rr_invited()))
 with check (owner = (select auth.uid()) and (select public.rr_invited()));
revoke all on public.rr_project_templates from public,anon;
grant select,insert,delete on public.rr_project_templates to authenticated;
