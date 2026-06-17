-- 0008_command_use_limit.sql
-- Combined per-user accepted-use limit for /lore summary and /lore catch-up.
-- Additive only: adds one guild setting, one metadata-only counter table, and
-- one atomic consume function. No message content is stored.
-- Apply in the Supabase SQL editor (no migration CLI in this project).

alter table public.guilds
  add column if not exists command_use_limit integer not null default 3;

alter table public.guilds
  drop constraint if exists guilds_command_use_limit_range;

alter table public.guilds
  add constraint guilds_command_use_limit_range
    check (command_use_limit between 0 and 1000);

create table if not exists public.user_command_uses (
  guild_id text not null references public.guilds(id) on delete cascade,
  user_id text not null,
  used_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (guild_id, user_id),
  constraint user_command_uses_used_count_nonnegative check (used_count >= 0)
);

alter table public.user_command_uses enable row level security;

create or replace function public.consume_user_command_use(
  p_guild_id text,
  p_user_id text
)
returns table (
  status text,
  command_use_limit integer,
  used_count integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_limit integer;
  v_used integer;
begin
  perform pg_advisory_xact_lock(hashtext(p_guild_id || ':' || p_user_id));

  insert into public.guilds (id)
  values (p_guild_id)
  on conflict (id) do nothing;

  select guilds.command_use_limit
    into v_limit
  from public.guilds
  where id = p_guild_id;

  if v_limit = 0 then
    status := 'unlimited';
    command_use_limit := v_limit;
    used_count := 0;
    return next;
    return;
  end if;

  select user_command_uses.used_count
    into v_used
  from public.user_command_uses
  where guild_id = p_guild_id and user_id = p_user_id
  for update;

  v_used := coalesce(v_used, 0);

  if v_used >= v_limit then
    status := 'exhausted';
    command_use_limit := v_limit;
    used_count := v_used;
    return next;
    return;
  end if;

  insert into public.user_command_uses (guild_id, user_id, used_count, updated_at)
  values (p_guild_id, p_user_id, v_used + 1, now())
  on conflict (guild_id, user_id) do update
    set used_count = excluded.used_count,
        updated_at = excluded.updated_at;

  status := 'allowed';
  command_use_limit := v_limit;
  used_count := v_used + 1;
  return next;
end;
$$;

-- ---------------------------------------------------------------------------
-- Rollback (run manually to undo):
--   drop function if exists public.consume_user_command_use(text, text);
--   drop table if exists public.user_command_uses;
--   alter table public.guilds drop constraint if exists guilds_command_use_limit_range;
--   alter table public.guilds drop column if exists command_use_limit;
-- ---------------------------------------------------------------------------
