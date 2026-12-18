-- Immediate, no-verification enrollment. The original confirmation_token column
-- is now an unsubscribe capability only; confirmed_at records enrollment time.
alter table public.studio_artist_email_jobs drop constraint studio_artist_email_jobs_kind_check;
alter table public.studio_artist_email_jobs add constraint studio_artist_email_jobs_kind_check check (kind in ('confirm','welcome','progress'));
create or replace function public.studio_artist_subscribe(p_token text,p_project text,p_email text,p_confirmation text)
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
 if found and existing.client_key=scope.client_key and (existing.unsubscribed_at is null and existing.confirmed_at is not null or existing.requested_at>now()-interval '1 hour') then return true; end if;
 if (select count(*) from public.studio_artist_subscriptions where email=p_email and requested_at>now()-interval '1 hour')>=3
 or (select count(*) from public.studio_artist_subscriptions where owner=scope.owner and project_id=p_project and requested_at>now()-interval '1 day')>=20
 or (select count(*) from public.studio_artist_subscriptions where owner=scope.owner and project_id=p_project and confirmed_at is not null and unsubscribed_at is null)>=20
 then return true; end if;
 -- Reenrollment invalidates all older confirmations and delivery jobs.
 if existing.id is not null then delete from public.studio_artist_subscriptions where id=existing.id; end if;
 insert into public.studio_artist_subscriptions(owner,project_id,share_token,client_key,email,confirmation_token,confirmed_at)
 values(scope.owner,p_project,p_token,scope.client_key,p_email,p_confirmation,now()) returning id into sub_id;
 insert into public.studio_artist_email_jobs(subscription_id,kind) values(sub_id,'welcome');
 return true;
end;
$$;
create or replace function public.studio_artist_email_preference(p_confirmation text,p_action text)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 if p_action<>'unsubscribe' then return false; end if;
 update public.studio_artist_subscriptions set unsubscribed_at=coalesce(unsubscribed_at,now()) where confirmation_token=p_confirmation;
 return found;
end;
$$;

create or replace function public.studio_artist_claim_email_jobs(p_owner text default null,p_project text default null,p_token text default null)
returns jsonb language sql security invoker set search_path='' as $$
 with eligible as (
  select j.id from public.studio_artist_email_jobs j join public.studio_artist_subscriptions s on s.id=j.subscription_id
  where j.sent_at is null and j.next_at<=now() and (j.lease_until is null or j.lease_until<=now())
   and j.attempts<6 and j.created_at>now()-interval '23 hours'
   and s.unsubscribed_at is null and s.confirmed_at is not null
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
