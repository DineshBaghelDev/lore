-- 0001_guild_config.sql
-- Per-channel enable/disable + guild config (admin commands).
-- Additive only: creates `guilds` and `channel_configs`. No locks, no backfill.
-- Apply in the Supabase SQL editor (no migration CLI in this project).

-- guilds: anchor row per Discord server. Later slices (retention, anonymize,
-- access control) add columns here.
create table if not exists public.guilds (
  id          text primary key,            -- Discord guild snowflake
  created_at  timestamptz not null default now()
);

-- channel_configs: per-channel summarization allow-list. Opt-in by default.
create table if not exists public.channel_configs (
  guild_id    text not null references public.guilds (id) on delete cascade,
  channel_id  text not null,               -- Discord channel snowflake
  enabled     boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (guild_id, channel_id)
);

-- No user-facing DB access in v1: the bot uses the service-role key (bypasses
-- RLS). Enable RLS with no policies so accidental anon/authenticated PostgREST
-- access is denied by default.
alter table public.guilds          enable row level security;
alter table public.channel_configs enable row level security;

-- ---------------------------------------------------------------------------
-- Rollback (run manually to undo):
--   drop table if exists public.channel_configs;
--   drop table if exists public.guilds;
-- ---------------------------------------------------------------------------
