-- Run as the database administrator. Verify counts and authorization only;
-- do not print account identities or workspace content.
begin;
select set_config('rr.test_usage_owner',(
 select u.id::text from auth.users u join public.rr_admins a on a.owner=u.id
 where lower(u.email)='jacob@jacobzang.com'
),true) is not null as owner_exists;
select set_config('rr.test_expected_count',(select count(*)::text from auth.users where email is not null),true) is not null as count_ready;
select set_config('rr.test_other',coalesce((select id::text from auth.users where lower(email)<>'jacob@jacobzang.com' limit 1),'ff2c3780-6915-438e-96b2-8ecef8dee899'),true) is not null as other_ready;
set local role service_role;
do $$
declare accounts jsonb;
begin
 accounts:=public.rr_admin_usage_accounts(current_setting('rr.test_usage_owner')::uuid);
 if jsonb_typeof(accounts)<>'array' or jsonb_array_length(accounts)<>current_setting('rr.test_expected_count')::int then
   raise exception 'Unexpected account count';
 end if;
 if exists(select 1 from jsonb_array_elements(accounts) a where not (a ?& array['id','email','name','createdAt','verified','protected']) or (select count(*) from jsonb_object_keys(a))<>6) then
   raise exception 'Unexpected account-list fields';
 end if;
 begin
   perform public.rr_admin_usage_accounts(current_setting('rr.test_other')::uuid);
   raise exception 'Other account allowed';
 exception when insufficient_privilege then null;
 end;
end $$;
reset role;
do $$
begin
 if has_function_privilege('authenticated','public.rr_admin_usage_accounts(uuid)','execute')
 or has_function_privilege('anon','public.rr_admin_usage_accounts(uuid)','execute')
 or has_schema_privilege('authenticated','rr_usage_private','usage')
 or not has_function_privilege('service_role','public.rr_admin_usage_accounts(uuid)','execute') then
  raise exception 'Incorrect account-list permissions';
 end if;
end $$;
select 'Verified owner list returns all registered accounts; other accounts denied' as result;
rollback;
