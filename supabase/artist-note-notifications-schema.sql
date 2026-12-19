-- One unread notification per artist/project note. New saves generate a new
-- opaque ID; acknowledging an older ID cannot clear a newer save.
alter table public.studio_artist_notes add column unread_id uuid;
create index studio_artist_notes_unread_owner on public.studio_artist_notes(owner,unread_id) where unread_id is not null;

create function public.studio_artist_notes_notify() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='INSERT' then
  if new.notes !~ '^[[:space:]]*$' then new.unread_id:=gen_random_uuid(); end if;
 elsif new.notes is distinct from old.notes then
  new.unread_id:=case when new.notes !~ '^[[:space:]]*$' then gen_random_uuid() else null end;
 end if;
 return new;
end $$;
revoke all on function public.studio_artist_notes_notify() from public,anon,authenticated;
grant execute on function public.studio_artist_notes_notify() to service_role;
create trigger studio_artist_notes_new_notification before insert or update of notes
 on public.studio_artist_notes for each row execute function public.studio_artist_notes_notify();

-- Notify once for existing, nonempty notes on currently assigned projects.
-- No notes, revisions, or timestamps are changed.
update public.studio_artist_notes n set unread_id=gen_random_uuid()
from public.studio_projects p
where p.owner=n.owner and p.id=n.project_id
 and n.client_key=coalesce('id:'||nullif(p.data->>'clientId',''),'name:'||(p.data->>'client'))
 and n.notes !~ '^[[:space:]]*$';

create function public.studio_artist_note_notifications(p_owner text)
returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',n.unread_id,'projectId',n.project_id,'client',coalesce(p.data->>'client',''),
  'project',coalesce(p.data->>'name',''),'updatedAt',n.updated_at
 ) order by n.updated_at desc,n.unread_id),'[]'::jsonb)
 from public.studio_artist_notes n join public.studio_projects p on p.owner=n.owner and p.id=n.project_id
 where n.owner=p_owner and n.unread_id is not null
 and n.client_key=coalesce('id:'||nullif(p.data->>'clientId',''),'name:'||(p.data->>'client'));
$$;
revoke all on function public.studio_artist_note_notifications(text) from public,anon,authenticated;
grant execute on function public.studio_artist_note_notifications(text) to service_role;

create function public.studio_artist_note_notifications_read(p_owner text,p_ids uuid[])
returns integer language plpgsql security invoker set search_path='' as $$
declare changed integer;
begin
 if p_owner is null or p_ids is null or cardinality(p_ids)>100 then return 0; end if;
 update public.studio_artist_notes set unread_id=null
 where owner=p_owner and unread_id=any(p_ids);
 get diagnostics changed=row_count;
 return changed;
end $$;
revoke all on function public.studio_artist_note_notifications_read(text,uuid[]) from public,anon,authenticated;
grant execute on function public.studio_artist_note_notifications_read(text,uuid[]) to service_role;
