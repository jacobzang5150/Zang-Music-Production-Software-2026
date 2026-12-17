-- Run on a development database or in a rolled-back transaction.
begin;
do $$
declare
 studio text:='beta:'||gen_random_uuid()::text;
 other_studio text:='beta:'||gen_random_uuid()::text;
 grant_token text:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 replacement_token text:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 result jsonb;
begin
 insert into public.studio_projects(owner,id,data) values
 (studio,'root','{"id":"root","name":"Main","client":"Artist","clientId":"client-a","type":"Single"}'),
 (studio,'same','{"id":"same","name":"Other","client":"Artist","clientId":"client-a","type":"EP"}'),
 (studio,'different','{"id":"different","name":"Private","client":"Artist","clientId":"client-b","type":"Single"}'),
 (studio,'delivered','{"id":"delivered","name":"Delivered","client":"Artist","clientId":"client-a","type":"Single","deliveredAt":"2026-12-01T00:00:00Z"}'),
 (other_studio,'foreign','{"id":"foreign","name":"Other owner","client":"Artist","clientId":"client-a","type":"Single"}');
 insert into public.studio_budgets(owner,id,data) values(studio,'root','{"id":"root","sheets":[]}'::jsonb);
 if public.studio_read_project_share(grant_token,null) is not null then raise exception 'unissued token resolved'; end if;
 if public.studio_manage_project_share(other_studio,'root','save',replacement_token,true,true) is not null then raise exception 'other owner created share'; end if;
 result:=public.studio_manage_project_share(studio,'root','save',grant_token,true,false);
 if result->'share'->>'token' is distinct from grant_token then raise exception 'failed to create grant'; end if;
 result:=public.studio_read_project_share(grant_token,null);
 if jsonb_array_length(result->'projects')<>2 or result->'budget'<>'null'::jsonb then raise exception 'incorrect visibility / budget private'; end if;
 if public.studio_read_project_share(grant_token,'different') is not null or public.studio_read_project_share(grant_token,'foreign') is not null or public.studio_read_project_share(grant_token,'delivered') is not null then raise exception 'scope leak'; end if;
 -- Expanding prior links to delivered projects is an explicit owner opt-in.
 result:=public.studio_manage_project_share_v2(studio,'root','read');
 if result->'share'->'includePast' is distinct from 'false'::jsonb then raise exception 'old link gained access'; end if;
 result:=public.studio_manage_project_share_v2(studio,'root','save',replacement_token,true,false,true);
 if result->'share'->>'token' is distinct from grant_token or result->'share'->'includePast' is distinct from 'true'::jsonb then raise exception 'past selection not saved'; end if;
 result:=public.studio_read_project_share(grant_token,null);
 if jsonb_array_length(result->'projects')<>3 or not(result->'projects' @> '[{"id":"delivered","delivered":true}]'::jsonb) then raise exception 'past project missing'; end if;
 if public.studio_read_project_share(grant_token,'delivered') is null or public.studio_read_project_share(grant_token,'delivered')->'budget' is distinct from 'null'::jsonb then raise exception 'past project scope incorrect'; end if;
 if public.studio_read_project_share(grant_token,'different') is not null or public.studio_read_project_share(grant_token,'foreign') is not null then raise exception 'past scope leak'; end if;
 perform public.studio_manage_project_share_v2(studio,'root','save',replacement_token,true,false,false);
 if public.studio_read_project_share(grant_token,'delivered') is not null then raise exception 'past visible after opt-out'; end if;
 if has_function_privilege('anon','public.studio_manage_project_share_v2(text,text,text,text,boolean,boolean,boolean)','execute') or has_function_privilege('authenticated','public.studio_manage_project_share_v2(text,text,text,text,boolean,boolean,boolean)','execute') then raise exception 'new RPC publicly accessible'; end if;
 result:=public.studio_manage_project_share(studio,'root','save',replacement_token,true,true);
 if result->'share'->>'token' is distinct from grant_token then raise exception 'link changed unexpectedly'; end if;
 if public.studio_read_project_share(grant_token,null)->'budget'='null'::jsonb then raise exception 'approved budget missing'; end if;
 if public.studio_read_project_share(grant_token,'same')->'budget'<>'null'::jsonb then raise exception 'secondary budget exposed'; end if;
 insert into public.studio_shared_budgets(owner,id,data) values(studio,'combined','{"id":"combined","sheets":[]}');
 insert into public.studio_budget_links(owner,project_id,budget_id) values(studio,'root','combined'),(studio,'different','combined');
 if public.studio_read_project_share(grant_token,null)->'budget'<>'null'::jsonb then raise exception 'cross-client linked budget leak'; end if;
 update public.studio_budget_links set project_id='same' where owner=studio and project_id='different';
 if public.studio_read_project_share(grant_token,null)->'budget'='null'::jsonb then raise exception 'same-client linked budget unavailable'; end if;
 perform public.studio_manage_project_share(studio,'root','save',replacement_token,false,false);
 if public.studio_read_project_share(grant_token,'same') is not null then raise exception 'secondary project visible after opt-out'; end if;
 perform public.studio_manage_project_share(studio,'root','revoke');
 if public.studio_read_project_share(grant_token,null) is not null then raise exception 'revoked link works'; end if;
 perform public.studio_manage_project_share(studio,'root','save',replacement_token,true,true);
 update public.studio_projects set data=jsonb_set(data,'{clientId}','"client-b"') where owner=studio and id='root';
 if public.studio_read_project_share(replacement_token,null) is not null then raise exception 'share survived reassignment'; end if;
 if has_table_privilege('anon','public.studio_project_shares','select') or has_table_privilege('authenticated','public.studio_project_shares','select') then raise exception 'public grants table readable'; end if;
 if has_function_privilege('anon','public.studio_read_project_share(text,text)','execute') or has_function_privilege('authenticated','public.studio_manage_project_share(text,text,text,text,boolean,boolean)','execute') then raise exception 'public RPC accessible'; end if;
 raise notice 'All project share isolation checks passed';
end;
$$;
rollback;
