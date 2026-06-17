-- 0002_user_checkpoints.sql
-- `/what-did-i-miss` since-last-check: per-user, per-channel checkpoint.
-- Additive only: creates `user_checkpoints`. No locks, no backfill (new table).
-- Apply in the Supabase SQL editor (no migration CLI in this project).

-- user_checkpoints: one row per (guild, channel, user). Stores the moment the
-- user last caught up so the next /what-did-i-miss only covers newer messages.
-- Holds no message content -- a timestamp only.
create table if not exists public.user_checkpoints (
  guild_id        text not null references public.guilds (id) on delete cascade,
  channel_id      text not null,               -- Discord channel snowflake
  user_id         text not null,               -- Discord user snowflake
  last_checked_at timestamptz not null,        -- boundary for the next catch-up
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  primary key (guild_id, channel_id, user_id)
);
-- No extra index: the PK serves the only query --
--   select last_checked_at where guild_id = $1 and channel_id = $2 and user_id = $3.
-- updated_at is set by the repo on each write (no trigger), matching channel_configs.

-- Same posture as guilds/channel_configs: the bot uses the service-role key
-- (bypasses RLS). Enable RLS with no policies so accidental anon/authenticated
-- PostgREST access is denied by default.
alter table public.user_checkpoints enable row level security;

-- ---------------------------------------------------------------------------
-- Rollback (run manually to undo):
--   drop table if exists public.user_checkpoints;
-- ---------------------------------------------------------------------------
