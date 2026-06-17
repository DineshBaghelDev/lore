# TODO.md

> Single source of truth for work status. High-level items come from
> plan-project (MVP list). Sub-todos are added by plan-feature when an
> item is picked up. Sub-todos are checked off by whatever skill
> completes that piece of work. Parent item moves to Done by
> review-diff once all its sub-todos are checked.

# Backlog

# In Progress

# Done
- [x] Privacy controls (configurable retention default 7d, anonymize toggle, delete-server-data)
- [x] Access control (admin-configurable summon role) + graceful permission-failure handling
- [x] Private/ephemeral delivery of summaries (+ opt-in `visible` flag to post publicly)
- [x] Structured summary generation via Gemini (updates, topics, decisions, open questions, action items, heated convos)
- [x] Bot skeleton & deploy (discord.js gateway, slash-command registration, Supabase + Gemini clients, Railway worker, env config)
- [x] On-demand `/summary` with time range (default last 24h, `hours` 1-168)
- [x] Per-channel enable/disable + guild config (admin commands)
- [x] `/what-did-i-miss` since-last-check using user checkpoints
