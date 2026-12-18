-- Private, project-scoped email opt-ins and durable delivery queue.
create table public.studio_artist_subscriptions (
 id uuid primary key default gen_random_uuid(),
 owner text not null,
 project_id text not null,
 share_token text not null references public.studio_project_shares(token) on delete cascade on update cascade,
 client_key text not null,
 email text not null check (length(email) between 3 and 254),
 confirmation_token text not null unique check (confirmation_token ~ '^[a-f0-9]{64}$'),
 requested_at timestamptz not null default now(),
 confirmed_at timestamptz,
 unsubscribed_at timestamptz,
 unique (owner,project_id,email),
 foreign key (owner,project_id) references public.studio_projects(owner,id) on delete cascade
);
create index studio_artist_subscriptions_email on public.studio_artist_subscriptions(email,requested_at);
create index studio_artist_subscriptions_share on public.studio_artist_subscriptions(share_token);
create table public.studio_artist_email_jobs (
 id uuid primary key default gen_random_uuid(),
 subscription_id uuid not null references public.studio_artist_subscriptions(id) on delete cascade,
 kind text not null check (kind in ('confirm','progress')),
 revision integer not null default 0,
 payload jsonb not null default '{}',
 created_at timestamptz not null default now(),
 next_at timestamptz not null default now(),
 lease_until timestamptz,
 attempts integer not null default 0,
 sent_at timestamptz,
 unique (subscription_id,kind,revision)
);
create index studio_artist_email_jobs_pending on public.studio_artist_email_jobs(next_at) where sent_at is null;
alter table public.studio_artist_subscriptions enable row level security;
alter table public.studio_artist_email_jobs enable row level security;
revoke all on public.studio_artist_subscriptions,public.studio_artist_email_jobs from public,anon,authenticated;
grant select,insert,update,delete on public.studio_artist_subscriptions,public.studio_artist_email_jobs to service_role;

-- Same scope as Artist View: the primary grant must still be valid and a secondary
-- project must have the same saved client ID. Never grant access by email or name.
create function public.studio_artist_scope(p_token text,p_project text)
returns table(owner text,client_key text) language sql stable security invoker set search_path='' as $$
 select s.owner,s.client_key
 from public.studio_project_shares s
 join public.studio_projects root on root.owner=s.owner and root.id=s.project_id
 join public.studio_projects target on target.owner=s.owner and target.id=p_project
 where s.token=p_token
 and s.client_key=coalesce('id:'||nullif(root.data->>'clientId',''),'name:'||(root.data->>'client'))
 and (target.id=s.project_id or s.client_key='id:'||nullif(target.data->>'clientId',''))
$$;

create function public.studio_artist_subscribe(p_token text,p_project text,p_email text,p_confirmation text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare scope record; existing public.studio_artist_subscriptions; sub_id uuid;
begin
 if p_email is null or length(p_email)>254 or p_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
 or p_confirmation is null or p_confirmation !~ '^[a-f0-9]{64}$' then return false; end if;
 select * into scope from public.studio_artist_scope(p_token,p_project);
 if not found then return false; end if;
 p_email:=lower(p_email);
 -- Serialize enrollment limits, including repeated requests from alternate shared links.
 perform pg_advisory_xact_lock(hashtextextended('artist-email:'||p_email,0));
 perform pg_advisory_xact_lock(hashtextextended('artist-project:'||scope.owner||':'||p_project,0));
 select * into existing from public.studio_artist_subscriptions
 where owner=scope.owner and project_id=p_project and email=p_email;
 if found and existing.client_key=scope.client_key and existing.unsubscribed_at is null
 and (existing.confirmed_at is not null or existing.requested_at>now()-interval '1 hour') then return true; end if;
 if (select count(*) from public.studio_artist_subscriptions where email=p_email and requested_at>now()-interval '1 hour')>=3
 or (select count(*) from public.studio_artist_subscriptions where owner=scope.owner and project_id=p_project and requested_at>now()-interval '1 day')>=20
 or (select count(*) from public.studio_artist_subscriptions where owner=scope.owner and project_id=p_project and confirmed_at is not null and unsubscribed_at is null)>=20
 then return true; end if;
 -- Reenrollment invalidates all older confirmations and delivery jobs.
 if existing.id is not null then delete from public.studio_artist_subscriptions where id=existing.id; end if;
 insert into public.studio_artist_subscriptions(owner,project_id,share_token,client_key,email,confirmation_token)
 values(scope.owner,p_project,p_token,scope.client_key,p_email,p_confirmation) returning id into sub_id;
 insert into public.studio_artist_email_jobs(subscription_id,kind) values(sub_id,'confirm');
 return true;
end;
$$;
create function public.studio_artist_email_preference(p_confirmation text,p_action text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_action='confirm' then
  update public.studio_artist_subscriptions s set confirmed_at=coalesce(s.confirmed_at,now())
  where s.confirmation_token=p_confirmation and s.unsubscribed_at is null
   and (s.confirmed_at is not null or s.requested_at>now()-interval '24 hours')
   and exists(select 1 from public.studio_artist_scope(s.share_token,s.project_id) g where g.owner=s.owner and g.client_key=s.client_key);
 elsif p_action='unsubscribe' then
  update public.studio_artist_subscriptions set unsubscribed_at=coalesce(unsubscribed_at,now()) where confirmation_token=p_confirmation;
 else return false; end if;
 return found;
end;
$$;

create function public.studio_enqueue_artist_notifications() returns trigger
language plpgsql security invoker set search_path='' as $$
declare completed jsonb;
begin
 if (old.data->>'clientId') is distinct from (new.data->>'clientId')
 or (nullif(new.data->>'clientId','') is null and (old.data->>'client') is distinct from (new.data->>'client')) then
  delete from public.studio_artist_subscriptions where owner=new.owner and project_id=new.id;
  return new;
 end if;
 if new.data->'songs' is not distinct from old.data->'songs' then return new; end if;
 if not exists(select 1 from public.studio_artist_subscriptions s where s.owner=new.owner and s.project_id=new.id and s.confirmed_at is not null and s.unsubscribed_at is null) then return new; end if;
 -- Only checked IDs newly added to each individual song, including substages.
 select coalesce(jsonb_agg(jsonb_build_object('song',song->>'name','stage',item->>'name','parent',parent_name)),'[]'::jsonb) into completed
 from jsonb_array_elements(coalesce(new.data->'songs','[]'::jsonb)) song
 left join lateral (select value previous_song from jsonb_array_elements(coalesce(old.data->'songs','[]'::jsonb)) where value->>'id'=song->>'id' limit 1) old_song on true
 cross join lateral jsonb_array_elements(coalesce(new.data->'stages','[]'::jsonb)) stage
 cross join lateral (
  select stage as item,null::text as parent_name
  union all select child,stage->>'name' from jsonb_array_elements(coalesce(stage->'substages','[]'::jsonb)) child
 ) items
 where coalesce(song->'completed','[]'::jsonb) ? (item->>'id')
 and not (coalesce(previous_song->'completed','[]'::jsonb) ? (item->>'id'));
 if jsonb_array_length(completed)=0 then return new; end if;
 insert into public.studio_artist_email_jobs(subscription_id,kind,revision,payload)
 select s.id,'progress',new.revision,jsonb_build_object('project',new.data->>'name','client',new.data->>'client','completed',completed)
 from public.studio_artist_subscriptions s
 where s.owner=new.owner and s.project_id=new.id and s.confirmed_at is not null and s.unsubscribed_at is null
 and exists(select 1 from public.studio_artist_scope(s.share_token,s.project_id) g where g.owner=s.owner and g.client_key=s.client_key)
 on conflict(subscription_id,kind,revision) do nothing;
 return new;
end;
$$;
create trigger studio_artist_email_checkoff after update of data on public.studio_projects
 for each row execute function public.studio_enqueue_artist_notifications();

-- Workers claim jobs atomically, validating the share again at delivery time.
create function public.studio_artist_claim_email_jobs(p_owner text default null,p_project text default null,p_token text default null)
returns jsonb language sql security invoker set search_path='' as $$
 with eligible as (
  select j.id from public.studio_artist_email_jobs j join public.studio_artist_subscriptions s on s.id=j.subscription_id
  where j.sent_at is null and j.next_at<=now() and (j.lease_until is null or j.lease_until<=now())
   and j.attempts<6 and j.created_at>now()-interval '23 hours'
   and s.unsubscribed_at is null and (j.kind='confirm' and s.confirmed_at is null or j.kind='progress' and s.confirmed_at is not null)
   and (p_owner is null or s.owner=p_owner) and (p_project is null or s.project_id=p_project)
   and (p_token is null or s.share_token=p_token)
   and exists(select 1 from public.studio_artist_scope(s.share_token,s.project_id) g where g.owner=s.owner and g.client_key=s.client_key)
  order by j.created_at limit 12 for update of j skip locked
 ), claimed as (
  update public.studio_artist_email_jobs j set lease_until=now()+interval '2 minutes',attempts=j.attempts+1
  from eligible e where j.id=e.id returning j.*
 )
 select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'kind',c.kind,'payload',c.payload,'attempt',c.attempts,
 'email',s.email,'confirmation',s.confirmation_token,'token',s.share_token,'project',s.project_id)),'[]'::jsonb)
 from claimed c join public.studio_artist_subscriptions s on s.id=c.subscription_id
$$;
create function public.studio_artist_finish_email_job(p_id uuid,p_attempt integer,p_sent boolean)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 update public.studio_artist_email_jobs set sent_at=case when p_sent then now() else null end,lease_until=null,
 next_at=now()+interval '5 minutes'*power(2,least(attempts,5))
 where id=p_id and attempts=p_attempt and sent_at is null;
 return found;
end;
$$;
revoke all on function public.studio_artist_scope(text,text),public.studio_artist_subscribe(text,text,text,text),
 public.studio_artist_email_preference(text,text),public.studio_enqueue_artist_notifications(),
 public.studio_artist_claim_email_jobs(text,text,text),public.studio_artist_finish_email_job(uuid,integer,boolean) from public,anon,authenticated;
grant execute on function public.studio_artist_scope(text,text),public.studio_artist_subscribe(text,text,text,text),
 public.studio_artist_email_preference(text,text),public.studio_enqueue_artist_notifications(),
 public.studio_artist_claim_email_jobs(text,text,text),public.studio_artist_finish_email_job(uuid,integer,boolean) to service_role;
