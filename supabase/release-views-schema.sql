create table public.rr_release_views (
  owner uuid not null references auth.users(id) on delete cascade,
  release text not null check (length(release) between 1 and 500),
  seen_at timestamptz not null default now(),
  primary key (owner, release)
);
alter table public.rr_release_views enable row level security;
create policy own_release_views on public.rr_release_views
  for all to authenticated
  using (owner = (select auth.uid()) and (select public.rr_invited()))
  with check (owner = (select auth.uid()) and (select public.rr_invited()));
grant select, insert, update, delete on public.rr_release_views to authenticated;
revoke all on public.rr_release_views from anon;
revoke truncate, references, trigger on public.rr_release_views from authenticated;
