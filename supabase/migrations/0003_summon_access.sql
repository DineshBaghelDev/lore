-- 0003_summon_access.sql
-- Access control: admin-configurable role that may request summaries.
-- Additive only: adds a nullable column to `guilds`. No locks, no backfill.
-- Apply in the Supabase SQL editor (no migration CLI in this project).

-- summon_role_id: when set, only members with this role (or Manage Server) may
-- run /summary and /what-did-i-miss. NULL (default) means everyone may summon.
alter table public.guilds
  add column if not exists summon_role_id text;

-- ---------------------------------------------------------------------------
-- Rollback (run manually to undo):
--   alter table public.guilds drop column if exists summon_role_id;
-- ---------------------------------------------------------------------------
