---
name: repo-orient
description: Use when starting work in a repo, when asked to "get oriented", "map the codebase", before planning/building any feature, or when asked how to deploy / set up env vars / troubleshoot a deploy. Produces a compact repo map and deploy guidance so later work touches pinpointed files instead of scanning everything.
---

# Repo Orient

## Purpose
Produce/refresh a minimal map of the codebase so every later skill edits
specific files instead of exploring the whole tree. Also explain deploy
steps when asked (never execute them).

## Inputs
- The repo root (current working directory).
- Optional: a feature area to focus the map on.
- For deploy questions: target platform and current config files.

## Outputs
Write or update `docs/REPO_MAP.md` containing ONLY:
1. Top-level module list, one line each: path — responsibility.
2. Where features live (the vertical-slice convention in use).
3. Entry points (routes, jobs, CLI).
4. Where NOT to edit (generated, vendored, migrations history).
5. Build/lint/test commands actually present in package manifests.
6. Deploy notes: required env var NAMES, platform deploy steps, migration
   ordering, likely failure points.

## Rules
- Read manifests and directory structure, not every file.
- INCREMENTAL REFRESH: if REPO_MAP.md exists, update only the lines for
  touched modules. Do not regenerate the whole map.
- Keep the map under 150 lines. Trim before adding.
- If a convention is unclear, state the ambiguity; do not invent one.
- Do not modify source code.
- NEVER run a deploy, migration, or destructive command. Explain only.
- Never print real secret values; reference names only.

## Failure conditions
- STOP if asked to map by reading every file: sample instead.
- STOP if no manifest/build files found; report and ask.
- STOP if asked to execute a deploy; explain why and hand back.

## Example invocations
- "Get oriented in this repo before we start."
- "Refresh the repo map for the billing area."
- "Walk me through deploying this to production."
