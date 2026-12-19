-- All sample data and acknowledgments are rolled back. No real notes touched.
begin;
set local role service_role;
do $$
declare
 studio text:='beta:'||gen_random_uuid()::text;
 other_studio text:='beta:'||gen_random_uuid()::text;
 token text:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 other_token text:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 first_id uuid;
 second_id uuid;
 other_id uuid;
 result jsonb;
begin
 insert into public.studio_projects(owner,id,data) values
 (studio,'root','{"id":"root","name":"Main","client":"Artist","clientId":"a","type":"Single","notes":"Private notes"}'),
 (studio,'same','{"id":"same","name":"Second","client":"Artist","clientId":"a","type":"Single"}'),
 (other_studio,'root','{"id":"root","name":"Other project","client":"Another Artist","clientId":"a","type":"Single"}');
 perform public.studio_manage_project_share_v2(studio,'root','save',token,true,false,true);
 perform public.studio_manage_project_share_v2(other_studio,'root','save',other_token,true,false,true);
 if jsonb_array_length(public.studio_artist_note_notifications(studio))<>0 then raise exception 'Notification before artist save'; end if;
 perform public.studio_artist_notes_shared(token,'root');
 if jsonb_array_length(public.studio_artist_note_notifications(studio))<>0 then raise exception 'Reading notes generated alert'; end if;
 perform public.studio_artist_notes_shared(token,'root','Saved feedback',0);
 result:=public.studio_artist_note_notifications(studio);
 if jsonb_array_length(result)<>1 or result->0->>'projectId'<>'root' or result::text ilike '%Saved feedback%' then raise exception 'Wrong notification projection'; end if;
 first_id:=(result->0->>'id')::uuid;
 perform public.studio_artist_notes_shared(token,'root','Saved feedback',0);
 perform public.studio_artist_notes_shared(token,'root','Saved feedback',1);
 if public.studio_artist_note_notifications(studio)->0->>'id'<>first_id::text then raise exception 'Unchanged retry generated duplicate'; end if;
 perform public.studio_artist_notes_shared(other_token,'root','Other tenant note',0);
 other_id:=(public.studio_artist_note_notifications(other_studio)->0->>'id')::uuid;
 if public.studio_artist_note_notifications_read(studio,array[other_id])<>0 then raise exception 'Cross-tenant acknowledgment'; end if;
 if public.studio_artist_note_notifications_read(studio,array[first_id])<>1 then raise exception 'Acknowledgment failed'; end if;
 if jsonb_array_length(public.studio_artist_note_notifications(studio))<>0 then raise exception 'Unread alert did not clear'; end if;
 if public.studio_artist_notes_owner(studio,'root')->>'notes'<>'Saved feedback' then raise exception 'Acknowledging deleted notes'; end if;
 perform public.studio_artist_notes_shared(token,'root','New revision',2);
 second_id:=(public.studio_artist_note_notifications(studio)->0->>'id')::uuid;
 if second_id is null or second_id=first_id then raise exception 'Edited note did not re-notify'; end if;
 if public.studio_artist_note_notifications_read(studio,array[first_id])<>0 then raise exception 'Old receipt marked a row'; end if;
 if public.studio_artist_note_notifications(studio)->0->>'id'<>second_id::text then raise exception 'Old receipt cleared newer edit'; end if;
 perform public.studio_artist_notes_shared(token,'same','Second project feedback',0);
 if jsonb_array_length(public.studio_artist_note_notifications(studio))<>2 then raise exception 'Distinct project alert missing'; end if;
 perform public.studio_artist_note_notifications_read(studio,array[second_id]);
 if jsonb_array_length(public.studio_artist_note_notifications(studio))<>1 or public.studio_artist_note_notifications(studio)->0->>'projectId'<>'same' then raise exception 'Cleared unrelated notification'; end if;
 perform public.studio_artist_notes_shared(token,'same',' ',1);
 if jsonb_array_length(public.studio_artist_note_notifications(studio))<>0 then raise exception 'Empty notes generated alert'; end if;
 if jsonb_array_length(public.studio_artist_note_notifications(other_studio))<>1 then raise exception 'Other tenant lost alerts'; end if;
end $$;
reset role;
do $$ begin
 if has_function_privilege('authenticated','public.studio_artist_note_notifications(text)','execute') or has_function_privilege('anon','public.studio_artist_note_notifications_read(text,uuid[])','execute') or has_function_privilege('authenticated','public.studio_artist_note_notifications_read(text,uuid[])','execute') then raise exception 'Public notifications RPC'; end if;
end $$;
select 'Artist notes notify only on changed saves; acknowledgment is specific and isolated' as result;
rollback;
