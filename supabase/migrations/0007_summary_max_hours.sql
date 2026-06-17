-- 0007_summary_max_hours.sql
-- Per-guild cap for explicit /lore summary lookback windows.
-- Additive only: adds one column to `guilds` with a safe default.
-- Apply in the Supabase SQL editor (no migration CLI in this project).

-- summary_max_hours: maximum number of hours a requester may summarize with
-- /lore summary. Defaults to 24h; admins may configure 1-168h (7 days).
alter table public.guilds
  add column if not exists summary_max_hours integer not null default 24;

alter table public.guilds
  drop constraint if exists guilds_summary_max_hours_range;

alter table public.guilds
  add constraint guilds_summary_max_hours_range
    check (summary_max_hours between 1 and 168);

-- ---------------------------------------------------------------------------
-- Rollback (run manually to undo):
--   alter table public.guilds drop constraint if exists guilds_summary_max_hours_range;
--   alter table public.guilds drop column if exists summary_max_hours;
-- ---------------------------------------------------------------------------
