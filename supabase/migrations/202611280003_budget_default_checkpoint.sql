create table public.rr_budget_defaults (
 owner uuid primary key, name text not null, model jsonb not null check(jsonb_typeof(model)='object'),
 foreign key(owner,name) references public.rr_templates(owner,name) on delete cascade
);
alter table public.rr_budget_defaults enable row level security;
revoke all on public.rr_budget_defaults from public,anon,authenticated;
grant select,insert,update,delete on public.rr_budget_defaults to authenticated;
create policy own_budget_default on public.rr_budget_defaults for all to authenticated
 using (owner=(select auth.uid()) and (select public.rr_invited())) with check (owner=(select auth.uid()) and (select public.rr_invited()));
insert into public.rr_budget_defaults(owner,name,model)
 select t.owner,t.name,t.model from public.rr_templates t join auth.users u on u.id=t.owner and u.raw_user_meta_data->>'rr_default_template'=t.name;
create function public.rr_save_template(p_name text,p_model jsonb,p_copy boolean,p_default boolean,p_clear boolean)
returns void language plpgsql security invoker set search_path='' as $$
declare uid uuid := auth.uid();
begin
 if p_copy then insert into public.rr_templates(owner,name,model) values(uid,p_name,p_model);
 else insert into public.rr_templates(owner,name,model) values(uid,p_name,p_model)
 on conflict(owner,name) do update set model=excluded.model; end if;
 if p_default then insert into public.rr_budget_defaults(owner,name,model) values(uid,p_name,p_model)
 on conflict(owner) do update set name=excluded.name,model=excluded.model;
 elsif p_clear then delete from public.rr_budget_defaults where owner=uid and name=p_name and model=p_model;
 end if;
end $$;
revoke all on function public.rr_save_template(text,jsonb,boolean,boolean,boolean) from public,anon;
grant execute on function public.rr_save_template(text,jsonb,boolean,boolean,boolean) to authenticated;
