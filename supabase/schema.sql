-- Run this SQL in your Supabase SQL Editor to enable persistent cloud storage for BriefReady.
create table if not exists public.briefready_projects (
  id text primary key,
  name text not null,
  status text not null default 'Draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  payload jsonb not null
);

create index if not exists briefready_projects_updated_idx
  on public.briefready_projects (updated_at desc);
