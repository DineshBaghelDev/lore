-- 0004_privacy.sql
-- Privacy controls: per-guild anonymize toggle and checkpoint retention window.
-- Additive only: adds two columns to `guilds` with safe defaults. No backfill.
-- Apply in the Supabase SQL editor (no migration CLI in this project).

-- anonymize: when true (default), summaries refer to authors as "User N".
--   When false, the prompt uses members' server display names.
-- retention_days: stale user_checkpoints are pruned after this many days
--   (default 7). The worker sweeps periodically; see src/features/privacy.
alter table public.guilds
  add column if not exists anonymize     boolean not null default true,
  add column if not exists retention_days integer not null default 7;

-- ---------------------------------------------------------------------------
-- Rollback (run manually to undo):
--   alter table public.guilds drop column if exists anonymize;
--   alter table public.guilds drop column if exists retention_days;
-- ---------------------------------------------------------------------------
