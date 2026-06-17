# AGENTS.md

## Stack
- Node.js + TypeScript, **discord.js** (gateway + slash commands).
- **Google Gemini** for summarization (`@google/genai`).
- **Supabase Postgres** for metadata only — no raw message content stored.
- **Hybrid ingestion**: message content is fetched live from the Discord API at
  summary time and discarded; only lightweight metadata persists (guild/channel
  config, user checkpoints, cached summaries under retention).
- **Railway** always-on worker. Auth via Discord permissions (no web login in v1).

## Architecture
- Vertical feature slices, one feature end-to-end at a time. No horizontal layers.
- A slice may span DB → command/handler → service → tests → docs. Defer adjacent features.
- Every module has a named, typed boundary. Cross only through it.
- Layout:
  - `src/index.ts` — gateway login + interaction router.
  - `src/lib/` — shared clients: `discord.ts`, `gemini.ts`, `db.ts` (Supabase), `config.ts` (env load + validate).
  - `src/features/<name>/` — one slice: `command.ts` (slash def + handler), `service.ts` (logic), `repo.ts` (DB access), `<name>.test.ts`.
  - `src/register-commands.ts` — one-off slash-command registration script.

## Conventions
- **Files** kebab-case; **types** PascalCase; **vars/functions** camelCase; **slash commands** lower-kebab.
- **Privacy first.** Never persist raw message content. Summaries and any LLM
  prompt logs respect the guild's anonymize flag. Honor retention on every write.
- **Errors never crash the worker.** Catch per interaction; reply with an
  ephemeral error message. Handle missing-permission / inaccessible-channel
  cases explicitly and tell the user what to fix.
- **Respect Discord rate limits** via discord.js built-ins; do not hardcode limits.
- **Times** stored UTC; summary ranges resolved against the requesting user/guild.
- **Summaries** produced as a typed structured object (updates, topics, decisions,
  open questions, action items, heated convos), then rendered to Discord embeds.
- **Access** is admin-configurable per guild (default admin/mod only).
- **Testing**: Vitest. Unit-test services with Gemini + Discord mocked. No live
  Discord calls in CI.
- **Secrets** as env vars, names only: `DISCORD_TOKEN`, `DISCORD_APP_ID`,
  `GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`.

## State files (authoritative — read/update, never duplicate)
- `docs/PROJECT.md` — the "why" and scope. Check every feature against it.
- `docs/TODO.md` — single source of truth for work status.
- `docs/REPO_MAP.md` — structural map. Read before planning/building/refactoring;
  skip for tasks with a named target. Run repo-orient if missing or stale.
- `docs/API.md` / `docs/DB.md` — current contracts and schema summaries.

## Core principles
- **Simplicity first.** Smallest correct solution. Boring over clever. Every abstraction earns its place.
- **Minimal diffs.** Touch the fewest files; justify broad changes. No drive-by edits, formatting, or unrelated refactors.
- **Edit before create.** Extend existing files/modules before adding new ones. New files only for clearer boundaries.
- **No premature abstraction.** No future-proofing, speculative wrappers, or patterns for problems we don't have yet.
- **Delete aggressively.** Remove dead code and unused helpers rather than preserving them.
- **Correctness over brevity.** Minimal ≠ incomplete. Never cut validation, security, error handling, or tests to shrink a diff.
- **Follow existing patterns.** Reuse project conventions and utilities. Ask before adding any dependency.

## Hard rules
- One feature at a time. No unrelated changes.
- Plan before building; build only from an approved plan.
- Git, deploy, and destructive/migration commands follow the Git & deploy section below — never act outside those rules.
- Never print real secrets; reference names only.

## Approval gates
- The plan, before building.
- Any schema change or migration.
- The diff, before commit.

## AI behavior
- State assumptions explicitly.
- Ambiguous requirements → ask high-leverage questions before proceeding.
- Scope grows → stop and propose a split.
- In doubt → choose the simpler design.

## Git & deploy
- Commit only after review-diff passes and the human approves the diff. Clear message; never commit unreviewed work.
- Ask before pushing to a shared branch.
- State what's irreversible before asking to deploy or migrate.

## Commands
- Dev:    `npm run dev`            (run the bot locally)
- Build:  `npm run build`
- Start:  `npm start`              (run compiled worker — Railway entry)
- Register slash commands: `npm run register`
- Lint:   `npm run lint`
- Test:   `npm test`              (Vitest)