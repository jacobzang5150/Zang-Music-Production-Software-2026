create table public.rr_admins(owner uuid primary key references auth.users(id) on delete cascade);
insert into public.rr_admins select id from auth.users where lower(email)='jacob@jacobzang.com';
create table public.rr_banned_emails(email text primary key, banned_at timestamptz not null default now());
create table public.rr_signup_alerts(id uuid primary key,email text not null,name text not null,created_at timestamptz not null,sent_at timestamptz);
alter table public.rr_admins enable row level security;
alter table public.rr_banned_emails enable row level security;
alter table public.rr_signup_alerts enable row level security;
revoke all on public.rr_admins,public.rr_banned_emails,public.rr_signup_alerts from public,anon,authenticated;
create function public.rr_is_admin() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.rr_admins where owner=auth.uid())
$$;
revoke all on function public.rr_is_admin() from public,anon;
grant execute on function public.rr_is_admin() to authenticated;
create or replace function public.rr_invited() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null
 and not exists(select 1 from public.rr_banned_emails b where b.email=lower(trim(u.email))))
$$;
create function public.rr_signup_event() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.rr_banned_emails where email=lower(trim(new.email))) then raise exception 'Registration unavailable for this email.';end if;
 insert into public.rr_signup_alerts values(new.id,new.email,coalesce(new.raw_user_meta_data->>'full_name',concat_ws(' ',new.raw_user_meta_data->>'first',new.raw_user_meta_data->>'last')),coalesce(new.created_at,now()),null);
 return new;
end $$;
revoke all on function public.rr_signup_event() from public,anon,authenticated;
create trigger rr_new_account before insert on auth.users for each row execute function public.rr_signup_event();
create function public.rr_manage_accounts(p_action text default 'list',p_id uuid default null,p_email text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare tenant text := 'beta:'||p_id::text; target_email text;
begin
 if not public.rr_is_admin() then raise exception 'Owner access required';end if;
 if p_action='list' then return jsonb_build_object('users',(select coalesce(jsonb_agg(jsonb_build_object('id',u.id,'email',u.email,'name',coalesce(p.settings->>'first',u.raw_user_meta_data->>'first','')||' '||coalesce(p.settings->>'last',u.raw_user_meta_data->>'last',''),'createdAt',u.created_at,'verified',u.email_confirmed_at is not null,'protected',exists(select 1 from public.rr_admins a where a.owner=u.id)) order by u.created_at desc),'[]') from auth.users u left join public.rr_profiles p on p.owner=u.id),'banned',(select coalesce(jsonb_agg(email),'[]') from public.rr_banned_emails));end if;
 if p_action='unban' then delete from public.rr_banned_emails where rr_banned_emails.email=lower(trim(p_email));return '{}'::jsonb;end if;
 if exists(select 1 from public.rr_admins where owner=p_id) then raise exception 'Cannot delete an owner';end if;
 select u.email into strict target_email from auth.users u where u.id=p_id;
 if p_action='ban' then insert into public.rr_banned_emails values(lower(trim(target_email)),now()) on conflict do nothing;
 elsif p_action<>'delete' then raise exception 'Invalid action';end if;
 delete from public.studio_budget_links where owner=tenant;
 delete from public.studio_invoices where owner=tenant;
 delete from public.studio_invoice_numbers where owner=tenant;
 delete from public.studio_shared_budgets where owner=tenant;
 delete from public.studio_budgets where owner=tenant;
 delete from public.studio_completion_history where owner=tenant;
 delete from public.studio_drive_auth where owner=tenant;
 delete from public.studio_drive_folders where owner=tenant;
 delete from public.studio_projects where owner=tenant;
 delete from public.studio_clients where owner=tenant;
 delete from public.studio_leads where owner=tenant;
 delete from auth.users where id=p_id;return '{}'::jsonb;
end $$;
revoke all on function public.rr_manage_accounts(text,uuid,text) from public,anon;
grant execute on function public.rr_manage_accounts(text,uuid,text) to authenticated;
alter table public.studio_projects add column created_at timestamptz;
create function public.rr_project_created() returns trigger language plpgsql set search_path='' as $$begin new.created_at=now();return new;end$$;
create trigger rr_project_creation before insert on public.studio_projects for each row execute function public.rr_project_created();
