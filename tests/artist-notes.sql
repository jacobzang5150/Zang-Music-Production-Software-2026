-- Synthetic data only, rolled back. Test the actual service-role RPC grants,
-- token authorization, cross-tenant/client isolation, revision safety and
-- preservation of the producer's private notes.
begin;
set local role service_role;
do $$
declare
 studio text:='beta:'||gen_random_uuid()::text;
 other_studio text:='beta:'||gen_random_uuid()::text;
 token text:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 second_token text:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 invalid_token text:=repeat('0',64);
 result jsonb;
begin
 insert into public.studio_projects(owner,id,data) values
 (studio,'root','{"id":"root","name":"Main","client":"Artist","clientId":"a","type":"Single","notes":"Producer private note"}'),
 (studio,'same','{"id":"same","name":"Second","client":"Artist","clientId":"a","type":"Single"}'),
 (studio,'different','{"id":"different","name":"Third","client":"Artist","clientId":"b","type":"Single"}'),
 (other_studio,'foreign','{"id":"foreign","name":"Foreign","client":"Artist","clientId":"a","type":"Single"}');
 perform public.studio_manage_project_share_v2(studio,'root','save',token,true,false,true);
 perform public.studio_manage_project_share_v2(studio,'same','save',second_token,true,false,true);
 if public.studio_artist_notes_shared(invalid_token,'root','not authorized',0) is not null then raise exception 'Invalid link allowed'; end if;
 if public.studio_artist_notes_shared(token,'different','not authorized',0) is not null or public.studio_artist_notes_shared(token,'foreign','not authorized',0) is not null then raise exception 'Cross-client or tenant write'; end if;
 result:=public.studio_artist_notes_shared(token,'root');
 if result->>'notes'<>'' or result->>'revision'<>'0' then raise exception 'New artist notes not empty'; end if;
 result:=public.studio_artist_notes_shared(token,'root','First artist note',0);
 if result->>'notes'<>'First artist note' or result->>'revision'<>'1' then raise exception 'First save failed'; end if;
 if public.studio_artist_notes_shared(second_token,'root')->>'notes'<>'First artist note' then raise exception 'Same-client link did not load shared note'; end if;
 result:=public.studio_artist_notes_shared(second_token,'root','Second artist note',1);
 if result->>'notes'<>'Second artist note' or result->>'revision'<>'2' then raise exception 'Edit failed'; end if;
 result:=public.studio_artist_notes_shared(token,'root','Stale overwrite',1);
 if result->>'conflict'<>'true' or result->>'notes'<>'Second artist note' then raise exception 'Stale save overwrote note'; end if;
 result:=public.studio_artist_notes_shared(token,'root','Second artist note',1);
 if result->>'conflict'<>'false' then raise exception 'Idempotent save retry not recognized'; end if;
 result:=public.studio_artist_notes_owner(studio,'root');
 if result->>'notes'<>'Second artist note' or public.studio_artist_notes_owner(other_studio,'root') is not null then raise exception 'Owner read is incorrect'; end if;
 if (select data->>'notes' from public.studio_projects where owner=studio and id='root')<>'Producer private note' then raise exception 'Producer note modified'; end if;
 if public.studio_artist_notes_shared(token,'same')->>'notes'<>'' then raise exception 'Notes leaked into another project'; end if;
 perform public.studio_artist_notes_shared(token,'same','Second project notes',0);
 update public.studio_projects set data=jsonb_set(data,'{clientId}','"b"') where owner=studio and id='same';
 if public.studio_artist_notes_shared(token,'same') is not null or public.studio_artist_notes_shared(second_token,'same') is not null then raise exception 'Reallocated project still visible'; end if;
 if public.studio_artist_notes_owner(studio,'same')->>'notes'<>'' then raise exception 'Previous client notes visible after reassignment'; end if;
 perform public.studio_manage_project_share_v2(studio,'root','revoke');
 if public.studio_artist_notes_shared(token,'root','not authorized',2) is not null then raise exception 'Revoked link still writes'; end if;
 if public.studio_artist_notes_owner(studio,'root')->>'notes'<>'Second artist note' then raise exception 'Producer lost notes after revocation'; end if;
 delete from public.studio_projects where owner=studio and id='root';
 if exists(select 1 from public.studio_artist_notes where owner=studio and project_id='root') then raise exception 'Deleted project retained notes'; end if;
end $$;
reset role;
do $$ begin
 if has_table_privilege('anon','public.studio_artist_notes','select,insert,update,delete') or has_table_privilege('authenticated','public.studio_artist_notes','select,insert,update,delete') or has_function_privilege('anon','public.studio_artist_notes_shared(text,text,text,integer)','execute') or has_function_privilege('authenticated','public.studio_artist_notes_shared(text,text,text,integer)','execute') or has_function_privilege('authenticated','public.studio_artist_notes_owner(text,text)','execute') then raise exception 'Artist notes directly exposed'; end if;
end $$;
select 'Artist note persistence, scope, conflict, private-note separation, and revoke tests passed' as result;
rollback;
