create table public.rr_instruments(
 owner uuid not null references auth.users(id) on delete cascade,
 name text not null check(length(name) between 1 and 120),
 name_key text generated always as (lower(btrim(name))) stored,
 primary key(owner,name_key)
);
alter table public.rr_instruments enable row level security;
revoke all on public.rr_instruments from public,anon,authenticated;
grant select on public.rr_instruments to authenticated;
grant select,insert on public.rr_instruments to service_role;
create policy own_instrument_catalog on public.rr_instruments for select to authenticated
 using(owner=(select auth.uid()) and (select public.rr_invited()));
create function public.rr_remember_instrument() returns trigger language plpgsql set search_path='' as $$
begin
 if new.owner ~ '^beta:[0-9a-f-]{36}$' and new.data->>'type'='Overdub' and length(trim(new.data->>'instrumentType')) between 1 and 120 then
  insert into public.rr_instruments(owner,name) values(substring(new.owner from 6)::uuid,trim(new.data->>'instrumentType')) on conflict do nothing;
 end if;
 return new;
end
$$;
revoke all on function public.rr_remember_instrument() from public,anon,authenticated;
create trigger rr_save_overdub_instrument after insert or update of data on public.studio_projects
 for each row execute function public.rr_remember_instrument();
