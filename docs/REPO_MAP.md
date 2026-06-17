# REPO_MAP.md

> Maintained by the repo-orient skill. Incremental refresh only - update
> the lines for touched modules, do not regenerate the whole file.
> Keep under 150 lines.

## Modules
- `src/lib/` - shared Discord, Gemini, Supabase, and config clients.
- `src/features/` - vertical feature slices; each slice owns command, service, repo, and tests.
- `supabase/migrations/` - plain SQL migrations applied manually in Supabase.
- `docs/` - authoritative project state, contracts, schema, TODO, and this repo map.
- `research/` - planning and research notes; not runtime code.

## Where features live
- `src/features/<name>/` holds `command.ts`, `service.ts`, `repo.ts`, and `<name>.test.ts`.
- Two slash-command bases: `/lore` (user) and `/lore-config` (admin, Manage Server).
  `src/features/lore/command.ts` composes the `/lore` base — each user feature
  (summary, catchup, help) exports a `build<X>Subcommand` configurator + its
  `handle<X>Command`, and `handleLoreCommand` routes by subcommand name. Admin
  config keeps its own base in `src/features/guild-config/command.ts` so Discord
  can gate it (subcommands can't nest three levels deep under `/lore`).
- `src/features/guild-config/access.ts` - shared summon gate (`memberCanSummon`,
  `getRequester`) + `GuildSettings`, used by the summary and catch-up slices. The
  summon allow-list (roles + users) lives in the `summon_principals` table;
  `guild-config/repo.ts` exposes `loadGuildSettings` as the shared reader both slices use.
- `src/features/privacy/prune.ts` - retention sweep (`pruneStaleCheckpoints`); no
  command of its own, scheduled from `src/index.ts`. Privacy admin commands live in
  the `/lore-config privacy` group inside `guild-config`.
- `src/features/usage-limit/` - shared metadata-only per-user quota for accepted
  `/lore summary` + `/lore catch-up` uses; enforced by both slices through
  `usage-limit/service.ts` and backed by `consume_user_command_use`.

## Entry points
- `src/index.ts` - Railway worker entry: Discord gateway login and interaction dispatch.
- `src/register-commands.ts` - one-off slash-command registration script.
- Wiring a new command: add its handler to the `commandHandlers` Map in `src/index.ts`
  and its `*Command.toJSON()` to the `commands` array in `src/register-commands.ts`.
  Handlers take `(interaction, service?)` with the service as a DI default param.

## Do not edit
- `node_modules/`, `dist/`, lockfile churn unless dependencies change.
- Existing migration history after it has been applied; add a new migration for later schema changes.

## Commands
- Dev:       `npm run dev`
- Build:     `npm run build`
- Start:     `npm start`          (Railway entry - node dist/index.js)
- Register:  `npm run register`   (push slash commands to Discord)
- Lint:      `npm run lint`
- Typecheck: `npm run typecheck`
- Test:      `npm test`

## Deploy
- Env var names: `DISCORD_TOKEN`, `DISCORD_APP_ID`, `DISCORD_DEV_GUILD_ID`, `GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`.
- Platform: Railway always-on worker runs `npm start` after build.
- Migration ordering: apply Supabase SQL migrations manually before deploying code that depends on them.
- Likely failure points: missing Discord privileged Message Content intent, stale slash-command registration, missing Supabase migration, invalid env vars.
