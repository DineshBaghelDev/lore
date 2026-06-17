# DB.md

> Current schema summary, not a migration log. Updated by
> design-schema whenever a migration is designed. One entry per table.

> Migrations live in `supabase/migrations/` as plain SQL, applied by hand in
> the Supabase SQL editor (no migration CLI). The bot uses the service-role
> key, which bypasses RLS.

## Tables

`guilds`
  - `id` (text PK, Discord guild snowflake), `created_at`
  - Anchor row per server; later slices add retention/anonymize/access columns.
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
    `/what-did-i-miss`; timestamp only, no message content.
  - No extra index: PK serves the point read by (guild, channel, user).
  - `updated_at` set by repo on each write (no trigger).
  - RLS: enabled, no policies (deny anon/authenticated; service role bypasses).
