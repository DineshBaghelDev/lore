# CLAUDE.md

Follow AGENTS.md for all project rules, architecture, and commands.

## State files
- docs/PROJECT.md — the "why" and scope (written by plan-project, rarely edited).
- docs/TODO.md — single source of truth for work status.
- docs/REPO_MAP.md — structural map of the codebase.
- docs/API.md / docs/DB.md — current contracts and schema summaries.

## Repo map
For tasks that require locating or scoping files (planning, building,
refactoring) — read docs/REPO_MAP.md first; run repo-orient if missing
or stale.
For tasks with a specific target already given (bug with a stack trace,
diff review, a named file) — skip it unless you get lost.

## Skill routing
plan-project, project-scaffold-planner, repo-orient, plan-feature, design-schema, build-slice,
write-tests, review-diff, hunt-bug, refactor-safe.
When unsure which applies, plan before acting.
