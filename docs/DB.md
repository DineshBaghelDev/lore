# DB.md

> Current schema summary, not a migration log. Updated by
> design-schema whenever a migration is designed. One entry per table.

> Migrations live in `supabase/migrations/` as plain SQL, applied by hand in
> the Supabase SQL editor (no migration CLI). The bot uses the service-role
> key, which bypasses RLS.

## Tables

`guilds`
  - `id` (text PK, Discord guild snowflake), `created_at`
  - `summon_role_id` — removed in mig 0005; replaced by the `summon_principals`
    allow-list (was added in mig 0003).
  - `summon_admins_only` (bool, default false, mig 0006) — when true, only Manage
    Server members may request summaries; takes precedence over `summon_principals`.
  - `anonymize` (bool, default true, mig 0004) — when true, summaries label authors
    "User N"; when false, prompts use members' server display names.
  - `retention_days` (int, default 7, mig 0004) — stale `user_checkpoints` are pruned
    after this many days by the worker's periodic sweep.
  - `summary_max_hours` (int, default 24, mig 0007) — maximum `/lore summary`
    lookback window a requester may ask for in this guild. App validation allows 1-168
    hours; database check constraint also caps it to that range.
  - `command_use_limit` (int, default 3, mig 0008) - combined per-user
    accepted-use limit for `/lore summary` + `/lore catch-up` in this guild. `0`
    means unlimited. App validation allows 0-1000; database check caps it to that range.
  - Anchor row per server. Settable columns are written via upsert (only the changed
    column), so other settings keep their values.
  - RLS: enabled, no policies (deny anon/authenticated; service role bypasses).

`summon_principals`
  - `guild_id` (text FK to `guilds.id`, on delete cascade), `principal_type`
    (text, `'role'` | `'user'`), `principal_id` (text), `created_at`
  - PK (`guild_id`, `principal_type`, `principal_id`). Allow-list of who may request
    summaries (mig 0005). Empty list for a guild = everyone may summon (Manage Server
    always may); non-empty = only listed roles/users (or Manage Server).
  - No extra index: PK serves the per-guild read.
  - RLS: enabled, no policies (deny anon/authenticated; service role bypasses).

`channel_configs`
  - `guild_id` (text FK to `guilds.id`, on delete cascade), `channel_id` (text),
    `enabled` (bool, default false), `created_at`, `updated_at`
  - PK (`guild_id`, `channel_id`). Per-channel summarization allow-list (opt-in).
  - No extra index: PK serves `where guild_id = $1 and enabled = true`.
  - `updated_at` set by repo on each write (no trigger).
  - RLS: enabled, no policies (deny anon/authenticated; service role bypasses).

`user_checkpoints`
  - `guild_id` (text FK to `guilds.id`, on delete cascade), `channel_id` (text),
    `user_id` (text), `last_checked_at` (timestamptz), `created_at`, `updated_at`
  - PK (`guild_id`, `channel_id`, `user_id`). Per-user catch-up boundary for
    `/lore catch-up`; timestamp only, no message content.
  - No extra index: PK serves the point read by (guild, channel, user).
  - `updated_at` set by repo on each write (no trigger).
  - RLS: enabled, no policies (deny anon/authenticated; service role bypasses).

`user_command_uses` (mig 0008)
  - `guild_id` (text FK to `guilds.id`, on delete cascade), `user_id` (text),
    `used_count` (int, default 0), `created_at`, `updated_at`
  - PK (`guild_id`, `user_id`). Counts accepted `/lore summary` and `/lore catch-up`
    requests together for a member in a guild. No message content is stored.
  - No extra index: PK serves the atomic consume function's point read/write by
    (guild, user).
  - RLS: enabled, no policies (deny anon/authenticated; service role bypasses).

## Functions

`consume_user_command_use(guild_id text, user_id text)` (mig 0008)
  - Atomically reads `guilds.command_use_limit`, returns unlimited when the limit is
    0, otherwise inserts/increments `user_command_uses.used_count` only if the user
    is still below the limit.
