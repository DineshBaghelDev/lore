# TODO.md

> Single source of truth for work status. High-level items come from
> plan-project (MVP list). Sub-todos are added by plan-feature when an
> item is picked up. Sub-todos are checked off by whatever skill
> completes that piece of work. Parent item moves to Done by
> review-diff once all its sub-todos are checked.

# Backlog

# In Progress
- [ ] Per-user combined summary/catch-up usage limit (default 3)
  - [x] Add additive usage-limit schema docs/migration: `guilds.command_use_limit`, `user_command_uses`, and an atomic consume function.
  - [x] Add `/lore-config usage set-limit [uses]` and `show` admin commands.
  - [x] Add a shared usage-limit service/repo boundary and enforce it in `/lore summary` and `/lore catch-up`.
  - [x] Update summary/catch-up/guild-config tests and API/DB docs.
- [ ] Configurable summary lookback limit (default 24h, max 7d)
  - [x] Add additive `guilds.summary_max_hours` schema docs/migration with default 24 and max 168 validation.
  - [x] Add `/lore-config summary set-limit [hours]` and `show` admin commands.
  - [x] Load the configured summary max with guild settings and enforce it in `/lore summary`.
  - [x] Update summary/guild-config tests and API/DB docs.

# Done
- [x] Namespace all commands: `/lore` base (summary, catch-up, help subcommands) + `/lore-config` base (admin channel/access/privacy groups); rewired registration + dispatch, rewrote /lore help text
- [x] Remove the 500-message fetch cap — summarize the full requested window so older in-range messages are never omitted (drops the now-dead `capped` flag/footer/prompt-note plumbing across fetch, summary/catchup services, summarize, render)
- [x] Paginate long summaries across multiple messages instead of trimming at the 10-embed cap
  - [x] `render.ts`: build all embeds without the 10-embed trim cap; group into message pages (≤10 embeds, ≤~5800 combined chars/page); add "Page X of Y" footer; drop the "trimmed to fit" note
  - [x] `summary/command.ts`: send each page (channel.send loop when visible; editReply + ephemeral followUp loop when private)
  - [x] `catchup/command.ts`: same multi-page send
  - [x] Tests: update render + both command tests for the paged shape; add a many-page case asserting nothing is dropped
  - [x] Docs: API.md renderSummary contract + /summary, /what-did-i-miss footer notes
- [x] `/help` command listing every command and what it does
- [x] Public-by-default delivery of summaries (`visible` flag defaults to True; set False for a private summary)
- [x] Privacy controls (configurable retention default 7d, anonymize toggle, delete-server-data)
- [x] Access control (admin-configurable summon role) + graceful permission-failure handling
  - [x] Symmetric grant/revoke: `summon_principals` allow-list (roles + users) replacing the
        single `summon_role_id` column (mig 0005); `access add-role/remove-role/add-user/remove-user/clear/show`
  - [x] `access admins-only` lockdown mode (`guilds.summon_admins_only`, mig 0006) — only
        Manage Server may summon; overrides the allow-list
- [x] Ephemeral loading/errors + `visible` flag controlling public vs. private summary delivery
- [x] Structured summary generation via Gemini (updates, topics, decisions, open questions, action items, heated convos)
- [x] Bot skeleton & deploy (discord.js gateway, slash-command registration, Supabase + Gemini clients, Railway worker, env config)
- [x] On-demand `/summary` with time range (default last 24h, `hours` 1-168)
- [x] Per-channel enable/disable + guild config (admin commands)
- [x] `/what-did-i-miss` since-last-check using user checkpoints
