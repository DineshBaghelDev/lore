---
name: plan-project
description: Use when starting a brand new project, choosing a tech stack, or planning at a product/architecture level before any features exist — "help me plan this app", "what stack should I use", "scope out the MVP". Asks extensive questions before producing a foundational plan. Writes PROJECT.md and seeds TODO.md.
---

# Plan Project

## Purpose
Establish the foundational decisions for a new project — stack, core
domain, MVP scope, and architecture conventions — and record them so
later work stays anchored. This is the one place where heavy upfront
questioning is correct, because these decisions are expensive to
reverse later.

## Inputs
- The user's idea/goal, however rough.

## Outputs
1. Product summary: who is this for, what does it do, what does it NOT do (v1).
2. Tech stack with rationale, covering: language/framework, database,
   hosting/deploy target, auth, and any non-negotiable integrations.
3. Core domain entities (5-10 max) and how they relate.
4. MVP feature list, explicitly split into "v1" and "later".
5. Vertical-slice convention to adopt (folder structure for features).
6. Project-specific conventions to seed AGENTS.md: naming, error handling,
   data formats, testing approach.
7. A draft AGENTS.md project-layer section (Stack/Architecture/Commands)
   ready to paste under the user's personal hard-rules layer.
8. WRITE docs/PROJECT.md: Goal, Users, Core value proposition,
   Out of scope (v1), MVP, Stack — using sections 1-4 above.
9. WRITE/seed docs/TODO.md: each v1 MVP feature becomes one unchecked
   item under "# Backlog". Do not add sub-todos here — those come from
   plan-feature when an item is picked up.

## Rules
- Ask broadly here — this is the exception to "minimal questions."
  Cover: target users, scale expectations, team size/experience, hosting
  constraints/budget, existing code or hard requirements, timeline,
  must-have integrations, and anything the user already knows they want.
- Group questions into rounds (don't ask 20 at once); 3-6 per round,
  follow up based on answers.
- Push back on stack choices that don't fit the stated scale/team —
  explain tradeoffs, don't just agree.
- Keep the entity list minimal; flag anything that looks speculative.
- Write NO application code. This produces planning artifacts only.
- End by recommending repo-orient (for existing code) or scaffolding
  the chosen structure, then plan-feature for the first slice.

## Failure conditions
- STOP if the user wants to skip straight to code — explain that the
  stack/architecture decisions made here are expensive to change later
  and worth 10 minutes of questions now.
- If the user already has strong, stated preferences for a section,
  don't re-litigate it — record it and move on.

## Example invocations
- "Help me plan a new SaaS app for freelancer invoicing."
- "What stack should I use for a real-time chat app with ~1000 users?"
- "I have an idea for X, help me scope the MVP."
