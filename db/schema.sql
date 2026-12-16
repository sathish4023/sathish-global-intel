-- Sathish Global Intel v4 — Phase 1 Database Schema (Supabase Postgres)
-- Run once in Supabase SQL Editor (free tier: 500 MB database, plenty for personal use).

create table if not exists sources (
  id text primary key,
  category text not null,
  name text not null,
  type text not null,
  url text not null,
  enabled boolean not null default true,
  poll_minutes integer not null default 5,
  last_ok timestamptz,
  last_error text,
  cursor text
);

create table if not exists items (
  id text primary key,
  canonical_key text unique not null,
  category text not null,
  subtags text[] not null default '{}',
  title text not null,
  summary text,
  url text,
  image_url text,
  country text,
  region text,
  lat double precision,
  lng double precision,
  event_time timestamptz not null,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  tier text not null check (tier in ('L1', 'L2', 'L3', 'SUPPRESSED')),
  score integer not null default 0,
  source_count integer not null default 1,
  sources jsonb not null default '[]'::jsonb,
  extra jsonb not null default '{}'::jsonb,
  purge_at timestamptz not null default (now() + interval '30 days')
);

create index if not exists idx_items_tier_time on items (tier, event_time desc);
create index if not exists idx_items_category_time on items (category, event_time desc);
create index if not exists idx_items_first_seen on items (first_seen desc);
create index if not exists idx_items_purge_at on items (purge_at);

create table if not exists watchlist (
  id serial primary key,
  keyword text unique not null,
  category text,
  min_tier text not null default 'L2' check (min_tier in ('L1', 'L2', 'L3'))
);

create table if not exists user_state (
  device_id text not null,
  item_id text not null references items(id) on delete cascade,
  state text not null check (state in ('seen', 'saved', 'pinned')),
  updated_at timestamptz not null default now(),
  expires_at timestamptz,
  primary key (device_id, item_id, state)
);

create index if not exists idx_user_state_device on user_state (device_id, state);
create index if not exists idx_user_state_expires on user_state (expires_at);

create table if not exists push_log (
  id bigserial primary key,
  item_id text not null,
  tier text not null,
  sent_at timestamptz not null default now()
);

create index if not exists idx_push_log_item on push_log (item_id, sent_at desc);

create table if not exists population_cache (
  country_iso text primary key,
  population bigint not null,
  birth_rate double precision,
  death_rate double precision,
  year integer not null,
  fetched_at timestamptz not null default now()
);

-- Default starter watchlist for Sathish
insert into watchlist (keyword, category, min_tier) values
  ('Avengers', 'movies', 'L2'),
  ('Dune', 'movies', 'L2'),
  ('ISRO', 'space', 'L2'),
  ('iPhone', 'mobiles', 'L2'),
  ('Royal Enfield', 'bikes', 'L2'),
  ('Chennai', 'tamil_nadu', 'L2')
on conflict (keyword) do nothing;
