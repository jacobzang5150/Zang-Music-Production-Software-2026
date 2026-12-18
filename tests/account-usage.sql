-- Roll back synthetic fixtures; never use a real customer's workspace for testing.
begin;
insert into auth.users(id,email,email_confirmed_at) values
 ('fdd2e30c-f1fb-41ba-85f1-7a1491e20801','rr-usage-admin@example.invalid',now()),
 ('fdd2e30c-f1fb-41ba-85f1-7a1491e20802','rr-usage-target@example.invalid',now()),
 ('fdd2e30c-f1fb-41ba-85f1-7a1491e20803','rr-usage-other@example.invalid',now());
insert into public.rr_admins(owner) values ('fdd2e30c-f1fb-41ba-85f1-7a1491e20801');
insert into public.studio_projects(owner,id,data) values
 ('beta:fdd2e30c-f1fb-41ba-85f1-7a1491e20802','fixture-usage-project','{"client":"Private fixture name","name":"Private fixture project","notes":"Private fixture notes","songs":[]}'),
 ('beta:fdd2e30c-f1fb-41ba-85f1-7a1491e20803','fixture-usage-other','{"client":"Another fixture","songs":[]}');
set local role service_role;
select public.rr_record_usage('fdd2e30c-f1fb-41ba-85f1-7a1491e20802','workspace');
select public.rr_record_usage('fdd2e30c-f1fb-41ba-85f1-7a1491e20802','budget');
select public.rr_record_usage('fdd2e30c-f1fb-41ba-85f1-7a1491e20802','budget');
select public.rr_record_usage('fdd2e30c-f1fb-41ba-85f1-7a1491e20802','timer');
do $$
declare result jsonb;
begin
 if public.rr_record_usage('fdd2e30c-f1fb-41ba-85f1-7a1491e20802','private data') then raise exception 'Non-allowlisted usage accepted'; end if;
 begin
  perform public.rr_admin_usage_summary('fdd2e30c-f1fb-41ba-85f1-7a1491e20803','fdd2e30c-f1fb-41ba-85f1-7a1491e20802');
  raise exception 'Non-owner accessed account summary';
 exception when insufficient_privilege then null; end;
 result:=public.rr_admin_usage_summary('fdd2e30c-f1fb-41ba-85f1-7a1491e20801','fdd2e30c-f1fb-41ba-85f1-7a1491e20802');
 if result->>'totalProjects'<>'1' or result->>'activeDays30'<>'1' or result->'featureDays'->>'budget'<>'1' or result->'featureDays'->>'timer'<>'1' or jsonb_array_length(result->'daily')<>30 then raise exception 'Unexpected aggregate: %',result; end if;
 if result::text ilike '%Private fixture%' or result::text ilike '%fixture-usage-project%' then raise exception 'Private project data exposed'; end if;
end $$;
reset role;
do $$
begin
 if has_function_privilege('authenticated','public.rr_admin_usage_summary(uuid,uuid)','execute') or has_function_privilege('anon','public.rr_admin_usage_summary(uuid,uuid)','execute') or has_function_privilege('authenticated','public.rr_record_usage(uuid,text)','execute') or has_table_privilege('authenticated','public.rr_usage_daily','select') or has_schema_privilege('authenticated','rr_usage_private','usage') then raise exception 'Unexpected direct user privilege'; end if;
 if (select count(*) from rr_usage_private.admin_reads where account_id='fdd2e30c-f1fb-41ba-85f1-7a1491e20802')<>1 then raise exception 'Missing audit record'; end if;
end $$;
select 'Owner-only usage summary, isolation, allowlist, aggregation, and audit passed' as result;
rollback;
