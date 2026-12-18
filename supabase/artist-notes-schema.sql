-- Artist notes are independent from private studio project notes. Each record is
-- scoped to the project AND its client identity, and removed with the project.
create table public.studio_artist_notes (
 owner text not null,
 project_id text not null,
 client_key text not null,
 notes text not null check (char_length(notes)<=10000),
 revision integer not null check(revision>0),
 updated_at timestamptz not null default now(),
 primary key(owner,project_id,client_key),
 foreign key(owner,project_id) references public.studio_projects(owner,id) on delete cascade
);
alter table public.studio_artist_notes enable row level security;
revoke all on public.studio_artist_notes from public,anon,authenticated;
grant select,insert,update,delete on public.studio_artist_notes to service_role;

-- Only the server calls this endpoint. Resolve the same scope as Artist View,
-- and lock project/share rows to serialize saves against client changes or
-- revocation. A link never grants access to another client's notes.
create function public.studio_artist_notes_shared(
 p_token text,p_project text,p_notes text default null,p_revision integer default null
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 g public.studio_project_shares;
 primary_data jsonb;
 selected_data jsonb;
 target text;
 note_row public.studio_artist_notes;
 conflict boolean:=false;
begin
 if p_token is null or p_token !~ '^[a-f0-9]{64}$' or p_project is null or char_length(p_project) not between 1 and 80 then return null; end if;
 select * into g from public.studio_project_shares where token=p_token;
 if not found then return null; end if;
 target:=p_project;
 select data into primary_data from public.studio_projects where owner=g.owner and id=g.project_id for share;
 if not found or g.client_key is distinct from coalesce('id:'||nullif(primary_data->>'clientId',''),'name:'||(primary_data->>'client')) then return null; end if;
 if target=g.project_id then selected_data:=primary_data;
 else
  select data into selected_data from public.studio_projects where owner=g.owner and id=target for share;
  if not found or g.client_key is distinct from ('id:'||nullif(selected_data->>'clientId','')) then return null; end if;
 end if;
 perform 1 from public.studio_project_shares where owner=g.owner and project_id=g.project_id and token=p_token and client_key=g.client_key for share;
 if not found then return null; end if;
 if p_notes is not null then
  if char_length(p_notes)>10000 or p_revision is null or p_revision<0 then raise exception 'Invalid notes' using errcode='22023'; end if;
  if p_revision=0 then
   insert into public.studio_artist_notes(owner,project_id,client_key,notes,revision)
    values(g.owner,target,g.client_key,p_notes,1)
    on conflict(owner,project_id,client_key) do nothing returning * into note_row;
  else
   update public.studio_artist_notes set notes=p_notes,revision=revision+1,updated_at=now()
    where owner=g.owner and project_id=target and client_key=g.client_key and revision=p_revision
    returning * into note_row;
  end if;
  if found then
   return jsonb_build_object('notes',note_row.notes,'revision',note_row.revision,'updatedAt',note_row.updated_at,'conflict',false);
  end if;
  conflict:=true;
 end if;
 select * into note_row from public.studio_artist_notes where owner=g.owner and project_id=target and client_key=g.client_key;
 return jsonb_build_object('notes',coalesce(note_row.notes,''),'revision',coalesce(note_row.revision,0),'updatedAt',note_row.updated_at,'conflict',conflict and note_row.notes is distinct from p_notes);
end $$;
revoke all on function public.studio_artist_notes_shared(text,text,text,integer) from public,anon,authenticated;
grant execute on function public.studio_artist_notes_shared(text,text,text,integer) to service_role;

-- Authenticated producer endpoint: the server supplies only its verified tenant.
create function public.studio_artist_notes_owner(p_owner text,p_project text)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('notes',coalesce(n.notes,''),'revision',coalesce(n.revision,0),'updatedAt',n.updated_at,'conflict',false)
 from public.studio_projects p left join public.studio_artist_notes n
 on n.owner=p.owner and n.project_id=p.id
 and n.client_key=coalesce('id:'||nullif(p.data->>'clientId',''),'name:'||(p.data->>'client'))
 where p.owner=p_owner and p.id=p_project;
$$;
revoke all on function public.studio_artist_notes_owner(text,text) from public,anon,authenticated;
grant execute on function public.studio_artist_notes_owner(text,text) to service_role;
