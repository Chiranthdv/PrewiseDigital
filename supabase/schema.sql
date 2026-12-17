-- Run this once in the Supabase SQL editor (Project → SQL Editor → New query).

create table if not exists public.users (
  id   text primary key,
  name text not null,
  role text not null check (role in ('CREATOR', 'REVIEWER'))
);

create table if not exists public.requests (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (char_length(title) between 3 and 120),
  description text not null check (char_length(description) between 10 and 2000),
  status      text not null default 'DRAFT'
              check (status in ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'CANCELLED')),
  created_by  text not null references public.users (id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists requests_status_idx     on public.requests (status);
create index if not exists requests_created_by_idx on public.requests (created_by);

-- All access goes through the Next.js API using the service-role key.
-- Enabling RLS with no policies blocks direct access via the public anon key.
alter table public.users    enable row level security;
alter table public.requests enable row level security;

insert into public.users (id, name, role) values
  ('u-creator-1',  'Alice (Creator)',  'CREATOR'),
  ('u-creator-2',  'Bob (Creator)',    'CREATOR'),
  ('u-reviewer-1', 'Carol (Reviewer)', 'REVIEWER')
on conflict (id) do nothing;
