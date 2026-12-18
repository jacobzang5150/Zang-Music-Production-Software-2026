-- The legacy account-management function is intentionally not granted to
-- normal authenticated sessions. Account analytics uses a separate read-only
-- function, scoped to the server and the verified proprietor.
create function rr_usage_private.account_list(p_admin uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not exists(
   select 1 from public.rr_admins a join auth.users u on u.id=a.owner
   where a.owner=p_admin and lower(u.email)='jacob@jacobzang.com'
     and u.email_confirmed_at is not null
 ) then
   raise exception 'Owner access required' using errcode='42501';
 end if;
 select coalesce(jsonb_agg(jsonb_build_object(
   'id',u.id,
   'email',u.email,
   'name',trim(coalesce(p.settings->>'first',u.raw_user_meta_data->>'first','')||' '||coalesce(p.settings->>'last',u.raw_user_meta_data->>'last','')),
   'createdAt',u.created_at,
   'verified',u.email_confirmed_at is not null,
   'protected',exists(select 1 from public.rr_admins a where a.owner=u.id)
 ) order by u.created_at desc),'[]'::jsonb) into result
 from auth.users u left join public.rr_profiles p on p.owner=u.id
 where u.email is not null;
 return result;
end $$;
revoke all on function rr_usage_private.account_list(uuid) from public,anon,authenticated;
grant execute on function rr_usage_private.account_list(uuid) to service_role;
create function public.rr_admin_usage_accounts(p_admin uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select rr_usage_private.account_list(p_admin)
$$;
revoke all on function public.rr_admin_usage_accounts(uuid) from public,anon,authenticated;
grant execute on function public.rr_admin_usage_accounts(uuid) to service_role;
