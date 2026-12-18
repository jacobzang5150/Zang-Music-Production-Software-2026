begin;
do $$
declare
 studio text:='beta:'||gen_random_uuid()::text;
 other_studio text:='beta:'||gen_random_uuid()::text;
 tok text:=repeat('a',64);
 confirm text:=repeat('c',64);
 confirm_other text:=repeat('d',64);
 fixture jsonb:='{"id":"root","name":"Track","client":"Artist","clientId":"artist","type":"Single","songs":[{"id":"song","name":"Track","completed":[]}],"stages":[{"id":"mix","name":"Mixing","substages":[{"id":"rev","name":"Revisions"}]}]}';
 jobs jsonb;
begin
 insert into public.studio_projects(owner,id,data) values
 (studio,'root',fixture),
 (studio,'same',jsonb_set(fixture,'{id}','"same"')),
 (studio,'other',jsonb_set(fixture,'{clientId}','"other"')),
 (other_studio,'root',fixture);
 insert into public.studio_project_shares(owner,project_id,token,client_key) values (studio,'root',tok,'id:artist');
 if public.studio_artist_subscribe(tok,'other','artist@example.invalid',confirm) then raise exception 'Wrong client can subscribe'; end if;
 if not public.studio_artist_subscribe(tok,'same','artist@example.invalid',confirm) then raise exception 'Same artist cannot subscribe'; end if;
 if not public.studio_artist_subscribe(tok,'same','ARTIST@example.invalid',confirm_other) then raise exception 'Duplicate request failed'; end if;
 if (select count(*) from public.studio_artist_subscriptions where owner=studio)<>1 then raise exception 'Duplicate address'; end if;
 -- Immediate subscription: no confirmation page or click required.
 jobs:=public.studio_artist_claim_email_jobs(studio,'same',tok);
 if jsonb_array_length(jobs)<>1 or jobs->0->>'kind'<>'welcome' then raise exception 'Welcome job missing'; end if;
 if jsonb_array_length(public.studio_artist_claim_email_jobs(studio,'same',tok))<>0 then raise exception 'Duplicate claim'; end if;
 perform public.studio_artist_finish_email_job((jobs->0->>'id')::uuid,1,true);
 update public.studio_projects set revision=revision+1,data=jsonb_set(data,'{songs,0,completed}','["mix"]') where owner=studio and id='same';
 jobs:=public.studio_artist_claim_email_jobs(studio,'same',tok);
 if jsonb_array_length(jobs)<>1 or jobs->0->>'kind'<>'progress' then raise exception 'Opt-in did not receive immediate progress'; end if;
 perform public.studio_artist_finish_email_job((jobs->0->>'id')::uuid,1,true);
 update public.studio_projects set revision=revision+1,data=jsonb_set(data,'{songs,0,completed}','["mix","rev"]') where owner=studio and id='same';
 jobs:=public.studio_artist_claim_email_jobs(studio,'same',tok);
 if jsonb_array_length(jobs)<>1 or jobs->0->'payload'->'completed'<> '[{"song":"Track","stage":"Revisions","parent":"Mixing"}]'::jsonb then raise exception 'New substage job incorrect'; end if;
 perform public.studio_artist_finish_email_job((jobs->0->>'id')::uuid,1,true);
 update public.studio_projects set revision=revision+1,data=jsonb_set(data,'{songs,0,completed}','["rev"]') where owner=studio and id='same';
 if jsonb_array_length(public.studio_artist_claim_email_jobs(studio,'same',tok))<>0 then raise exception 'Unchecking generated a notification'; end if;
 update public.studio_projects set revision=revision+1,data=jsonb_set(data,'{songs,0,completed}','["mix","rev"]') where owner=studio and id='same';
 jobs:=public.studio_artist_claim_email_jobs(studio,'same',tok);
 if jsonb_array_length(jobs)<>1 or jobs->0->'payload'->'completed'<> '[{"song":"Track","stage":"Mixing","parent":null}]'::jsonb then raise exception 'New parent job incorrect'; end if;
 if not public.studio_artist_email_preference(confirm,'unsubscribe') then raise exception 'Unsubscribe failed'; end if;
 update public.studio_projects set revision=revision+1,data=jsonb_set(data,'{songs,0,completed}','[]') where owner=studio and id='same';
 update public.studio_projects set revision=revision+1,data=jsonb_set(data,'{songs,0,completed}','["mix","rev"]') where owner=studio and id='same';
 if jsonb_array_length(public.studio_artist_claim_email_jobs(studio,'same',tok))<>0 then raise exception 'Unsubscribed receives mail'; end if;
 delete from public.studio_project_shares where token=tok;
 if exists(select 1 from public.studio_artist_subscriptions where owner=studio) then raise exception 'Subscription survived revocation'; end if;
 if has_table_privilege('anon','public.studio_artist_subscriptions','select') or has_function_privilege('authenticated','public.studio_artist_subscribe(text,text,text,text)','execute') then raise exception 'Private email data exposed'; end if;
end;
$$;
rollback;
