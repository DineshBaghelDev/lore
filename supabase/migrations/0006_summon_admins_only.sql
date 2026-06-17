-- 0006_summon_admins_only.sql
-- Add an explicit "admins only" lockdown mode for summon access. When true, only
-- members with Manage Server may request summaries, regardless of the
-- `summon_principals` allow-list (the flag takes precedence). Additive only.
-- Apply in the Supabase SQL editor (no migration CLI in this project).

-- summon_admins_only: false (default) keeps the allow-list semantics from mig 0005
-- (empty = everyone, non-empty = listed principals + Manage Server). true locks
-- summaries to Manage Server members only.
alter table public.guilds
  add column if not exists summon_admins_only boolean not null default false;

-- ---------------------------------------------------------------------------
-- Rollback (run manually to undo):
--   alter table public.guilds drop column if exists summon_admins_only;
-- ---------------------------------------------------------------------------
