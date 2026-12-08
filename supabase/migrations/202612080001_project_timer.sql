alter table public.studio_projects
  add column timer_state jsonb,
  add column timer_version bigint not null default 0;
