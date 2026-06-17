-- 0005_summon_principals.sql
-- Access control, take two: replace the single `guilds.summon_role_id` column
-- with a `summon_principals` allow-list so roles AND individual users can be
-- granted/revoked independently. Backfills the old single role, then drops it.
-- Apply in the Supabase SQL editor (no migration CLI in this project).

-- Allow-list of principals (roles or users) permitted to request summaries.
-- Empty list for a guild = everyone may summon (preserves prior default).
-- Non-empty = only listed principals (or Manage Server) may summon.
create table if not exists public.summon_principals (
  guild_id text not null references public.guilds(id) on delete cascade,
  principal_type text not null check (principal_type in ('role', 'user')),
  principal_id text not null,
  created_at timestamptz not null default now(),
  primary key (guild_id, principal_type, principal_id)
);

-- PK already serves the per-guild read; no extra index needed.

alter table public.summon_principals enable row level security;
-- No policies: deny anon/authenticated; the bot's service-role key bypasses RLS.

-- Backfill: carry each guild's existing single summon role into the new table.
insert into public.summon_principals (guild_id, principal_type, principal_id)
select id, 'role', summon_role_id
from public.guilds
where summon_role_id is not null
on conflict do nothing;

-- Retire the old single-role column now that the allow-list owns access.
alter table public.guilds
  drop column if exists summon_role_id;

-- ---------------------------------------------------------------------------
-- Rollback (run manually to undo):
--   alter table public.guilds add column if not exists summon_role_id text;
--   update public.guilds g set summon_role_id = (
--     select principal_id from public.summon_principals p
--     where p.guild_id = g.id and p.principal_type = 'role' limit 1
--   );
--   drop table if exists public.summon_principals;
-- ---------------------------------------------------------------------------
