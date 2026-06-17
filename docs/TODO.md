# TODO.md

> Single source of truth for work status. High-level items come from
> plan-project (MVP list). Sub-todos are added by plan-feature when an
> item is picked up. Sub-todos are checked off by whatever skill
> completes that piece of work. Parent item moves to Done by
> review-diff once all its sub-todos are checked.

# Backlog
- [x] Bot skeleton & deploy (discord.js gateway, slash-command registration, Supabase + Gemini clients, Railway worker, env config)
- [ ] On-demand `/summary` with time range (today, last N hours)
- [ ] `/what-did-i-miss` since-last-check using user checkpoints
- [ ] Structured summary generation via Gemini (updates, topics, decisions, open questions, action items, heated convos)
- [ ] Private/ephemeral delivery of summaries to the requester
- [ ] Access control (admin-configurable who can summon) + graceful permission-failure handling
- [ ] Privacy controls (configurable retention default 7d, anonymize toggle, delete-server-data)

# In Progress

# Done
- [x] Per-channel enable/disable + guild config (admin commands)
