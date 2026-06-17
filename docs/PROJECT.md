# PROJECT.md

> Written by plan-project. Rarely edited after — update only on a real
> pivot, not per-feature.

## Goal
An AI Discord summarizer bot that lets server owners, moderators, and busy
members catch up on what they missed in selected channels. On demand, it
fetches recent messages and returns a concise, structured breakdown —
important updates, main topics, decisions, open questions, action items,
and heated/notable conversations — so the user can jump into only the
threads that matter. v1 targets one or a few owned servers, not a public
marketplace.

## Users
Discord server owners, moderators, community managers, and team leads of
active communities. They use it ad hoc when returning after being away
("what did I miss?") and for periodic catch-up. Frequency is casual:
a handful of summary requests per user per day across a few enabled
channels.

## Core value proposition
Understand missed conversations in seconds — what mattered and what needs
attention — without reading hundreds of messages, while storing as little
message data as possible.

## Out of scope (v1)
- Public SaaS dashboard, billing, subscriptions.
- Scheduled/automatic digests (on-demand only in v1; daily digest is "later").
- Multi-server analytics and sentiment dashboards.
- Moderation automation, warnings, bans.
- Full historical archive search / messages from before the bot was added.
- Voice channel transcription.
- Vector DB / semantic search and custom fine-tuned models.
- Web dashboard + Discord OAuth (deferred to public-beta stack).
- Complex role-based permissions beyond admin control + one opt-in toggle.

## MVP
- [ ] Bot skeleton & deploy (discord.js gateway, slash-command registration, Supabase + Gemini clients, Railway worker, env config)
- [ ] Per-channel enable/disable + guild config (admin commands)
- [ ] On-demand `/summary` with time range (today, last N hours)
- [ ] `/what-did-i-miss` since-last-check using user checkpoints
- [ ] Structured summary generation via Gemini (updates, topics, decisions, open questions, action items, heated convos)
- [ ] Private/ephemeral delivery of summaries to the requester
- [ ] Access control (admin-configurable who can summon) + graceful permission-failure handling
- [ ] Privacy controls (configurable retention default 7d, anonymize toggle, delete-server-data)

## Stack
- **Node.js + TypeScript + discord.js** — most mature Discord library; gateway + slash commands.
- **Google Gemini** — structured summarization with large context for busy channels.
- **Supabase Postgres** — metadata only (no raw message content); free dashboard for inspection.
- **Hybrid ingestion** — fetch message content live from the Discord API at summary time and discard; persist only lightweight metadata (checkpoints, config, cached summaries under retention).
- **Railway** — simple always-on worker hosting for a solo dev.
- **Auth** — Discord server permissions; admin-configurable access, no separate login in v1.
