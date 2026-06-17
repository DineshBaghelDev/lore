---
name: project-scaffold-planner
description: Use after plan-project, before repo-orient, when setting up a new project's workspace — "how do I set this up", "what do I need to scaffold", "what services/env/folders does this need". Plans the setup: accounts, tools, env, folder structure, and the safe setup order. Does NOT implement features.
---

# Project Scaffold Planner

## Purpose
Given the project type, chosen stack, and plan-project output, define
what must be set up before feature work can start: services, tools, env,
folder structure, and the safest order to do it in. This plans HOW to
stand up the workspace — distinct from plan-project (what to build) and
repo-orient (mapping what already exists).

## Inputs
- docs/PROJECT.md (stack + MVP, written by plan-project).
- Project type / runtime (web app, worker, bot, CLI, etc.).

## Outputs
1. Required accounts/services (e.g. Discord Developer Portal app, hosting).
2. Local tools to install (runtimes, CLIs, package managers + versions).
3. Env variables needed — NAMES and purpose only, never values.
4. Folder structure (the vertical-slice layout from PROJECT.md).
5. Setup commands (init, install, scaffold — not deploy).
6. Files to create (config, entry points, registration scripts).
7. What the HUMAN must do manually (accounts, tokens, billing, OAuth,
   anything irreversible or requiring credentials).
8. What the AGENT can generate (base folders, config stubs, boilerplate).
9. The first vertical slice to build (hand off to plan-feature).

## Rules
- Do NOT implement features. Base folders and config stubs only.
- Split every setup step into HUMAN or AGENT explicitly (outputs 7 vs 8).
- Anything needing a credential, account, payment, or an irreversible
  action is ALWAYS a human step — never attempt it.
- Env vars: list names and purpose; never generate or print real values.
- Order steps so nothing depends on a step that hasn't run yet
  (accounts → tools → env → folders → config → registration).
- Do not create accounts, deploy, or run destructive commands.
- Prefer the minimal scaffold the MVP needs; no speculative structure.

## Failure conditions
- STOP if PROJECT.md / a chosen stack is missing — run plan-project first.
- STOP if asked to perform a human step (create account, enter a token);
  hand it back with exact instructions instead.
- STOP if asked to build a feature; that's plan-feature → build-slice.

## Example invocations
- "Scaffold-plan this Discord bot before we start."
- "What do I need to set up for the project we just planned?"
- "Define the workspace setup and folder structure."