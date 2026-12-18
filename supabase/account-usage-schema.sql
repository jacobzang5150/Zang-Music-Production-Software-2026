-- Minimal daily usage metrics: no project IDs, client identities, URLs, contents,
-- billing data, IP addresses or device identifiers. Server-only access.
create table public.rr_usage_daily (
 owner uuid not null references auth.users(id) on delete cascade,
 day date not null,
 last_seen timestamptz not null,
 features text[] not null default array[]::text[],
 primary key(owner,day),
 check(features <@ array['workspace','home','queue','clients','graphs','budget','invoice','timer','sharing','drive']::text[])
);
alter table public.rr_usage_daily enable row level security;
revoke all on public.rr_usage_daily from public,anon,authenticated;
grant select,insert,update,delete on public.rr_usage_daily to service_role;

-- The API derives p_owner only from the verified server session.
create function public.rr_record_usage(p_owner uuid,p_feature text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare seen_at timestamptz:=now(); utc_day date:=(seen_at at time zone 'UTC')::date;
begin
 if p_owner is null or p_feature is null or p_feature not in ('workspace','home','queue','clients','graphs','budget','invoice','timer','sharing','drive') then return false; end if;
 insert into public.rr_usage_daily(owner,day,last_seen,features) values(p_owner,utc_day,seen_at,array[p_feature])
 on conflict(owner,day) do update set last_seen=greatest(rr_usage_daily.last_seen,excluded.last_seen),
 features=case when p_feature=any(rr_usage_daily.features) then rr_usage_daily.features else rr_usage_daily.features||p_feature end
 where rr_usage_daily.last_seen<seen_at-interval '15 minutes' or not(p_feature=any(rr_usage_daily.features));
 delete from public.rr_usage_daily where owner=p_owner and day<utc_day-90;
 return true;
end $$;
revoke all on function public.rr_record_usage(uuid,text) from public,anon,authenticated;
grant execute on function public.rr_record_usage(uuid,text) to service_role;

create schema if not exists rr_usage_private;
revoke all on schema rr_usage_private from public,anon,authenticated;
grant usage on schema rr_usage_private to service_role;
create table rr_usage_private.admin_reads(
 admin_id uuid not null references auth.users(id) on delete cascade,
 account_id uuid not null references auth.users(id) on delete cascade,
 viewed_at timestamptz not null default now()
);
alter table rr_usage_private.admin_reads enable row level security;
revoke all on rr_usage_private.admin_reads from public,anon,authenticated,service_role;

-- This narrowly scoped SECURITY DEFINER lives outside the exposed API schema
-- because auth.users is not readable by service_role. It checks the owner's
-- administrator membership again and returns only counts and timestamps.
create function rr_usage_private.account_summary(p_admin uuid,p_account uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare tenant text:='beta:'||p_account::text;
 sign_in timestamptz; seen timestamptz;
 today date:=(now() at time zone 'UTC')::date;
 result jsonb;
begin
 if p_admin is null or not exists(select 1 from public.rr_admins where owner=p_admin) then raise exception 'Owner access required' using errcode='42501';end if;
 select last_sign_in_at into sign_in from auth.users where id=p_account;
 if not found then return null; end if;
 select greatest(sign_in,
  (select max(last_seen) from public.rr_usage_daily where owner=p_account),
  (select max(checked_at) from public.studio_completion_history where owner=tenant),
  (select max(created_at) from public.studio_projects where owner=tenant),
  (select max(seen_at) from public.rr_release_views where owner=p_account))
 into seen;
 insert into rr_usage_private.admin_reads(admin_id,account_id) values(p_admin,p_account);
 with projects as (
  select data,timer_state from public.studio_projects where owner=tenant
 ), counts as (
  select count(*) as total,
  count(*) filter(where nullif(data->>'deliveredAt','') is not null) as delivered,
  count(*) filter(where nullif(data->>'deliveredAt','') is null and coalesce(data->>'onHold','false')='true') as on_hold,
  count(*) filter(where nullif(data->>'deliveredAt','') is null and coalesce(data->>'onHold','false')<>'true') as active,
  coalesce(sum(case when jsonb_typeof(data->'songs')='array' then jsonb_array_length(data->'songs') else 0 end),0) as songs,
  count(*) filter(where nullif(timer_state->>'startedAt','') is not null or coalesce(timer_state->>'elapsedMs','0')<>'0') as timers
  from projects
 ), usage as (
  select day,last_seen,features from public.rr_usage_daily where owner=p_account and day between today-29 and today
 ), daily as (
  select d.day::date as day,
   exists(select 1 from usage u where u.day=d.day::date) as active,
   coalesce(h.n,0) as checkoffs
  from generate_series((today-29)::timestamp,today::timestamp,interval '1 day') d(day)
  left join (
   select (checked_at at time zone 'UTC')::date as day,count(*) as n
   from public.studio_completion_history where owner=tenant and checked_at>=((today-29)::timestamp at time zone 'UTC') group by 1
  ) h on h.day=d.day::date
 ), feature_days as (
  select f.feature,count(u.day) as days
  from unnest(array['home','queue','clients','graphs','budget','invoice','timer','sharing','drive']) f(feature)
  left join usage u on f.feature=any(u.features)
  group by f.feature
 )
 select jsonb_build_object(
  'lastSignIn',sign_in,'lastRecordedActivity',seen,'lastWorkspaceVisit',(select max(last_seen) from public.rr_usage_daily where owner=p_account),
  'activeDays30',(select count(*) from usage),'checkoffs30',(select coalesce(sum(checkoffs),0) from daily),
  'totalProjects',counts.total,'activeProjects',counts.active,'deliveredProjects',counts.delivered,'onHoldProjects',counts.on_hold,'songs',counts.songs,
  'clients',(select count(*) from public.studio_clients where owner=tenant),
  'savedTimers',counts.timers,'budgets',(select count(*) from public.studio_budgets where owner=tenant)+(select count(*) from public.studio_shared_budgets where owner=tenant),
  'invoices',(select count(*) from public.studio_invoices where owner=tenant),
  'artistLinks',(select count(*) from public.studio_project_shares where owner=tenant),
  'templates',(select count(*) from public.rr_project_templates where owner=p_account),
  'driveConnected',exists(select 1 from public.studio_drive_auth where owner=tenant),
  'daily',(select coalesce(jsonb_agg(jsonb_build_object('day',day,'active',active,'checkoffs',checkoffs) order by day),'[]'::jsonb) from daily),
  'featureDays',(select coalesce(jsonb_object_agg(feature,days),'{}'::jsonb) from feature_days)
 ) into result from counts;
 return result;
end $$;
revoke all on function rr_usage_private.account_summary(uuid,uuid) from public,anon,authenticated;
grant execute on function rr_usage_private.account_summary(uuid,uuid) to service_role;
create function public.rr_admin_usage_summary(p_admin uuid,p_account uuid)
returns jsonb language sql security invoker set search_path='' as $$
 select rr_usage_private.account_summary(p_admin,p_account)
$$;
revoke all on function public.rr_admin_usage_summary(uuid,uuid) from public,anon,authenticated;
grant execute on function public.rr_admin_usage_summary(uuid,uuid) to service_role;
