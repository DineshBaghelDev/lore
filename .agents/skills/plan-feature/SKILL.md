---
name: plan-feature
description: Use when asked to "plan a feature", design before coding, or break work into a vertical slice. Produces a plan with bounded questions and explicit assumptions; writes no application code but updates TODO.md and API.md.
---

# Plan Feature

## Purpose
Turn a feature request into one buildable vertical slice with a clear
implementation order, before any code is written.

## Inputs
- Feature description from the user.
- `docs/REPO_MAP.md` if present (read it first).
- `docs/PROJECT.md` if present — check the feature against MVP/scope.
- `docs/TODO.md` if present.

## Outputs
A plan with these sections, in order:
1. Restated goal (one paragraph).
2. Scope check: does this match an item in PROJECT.md's MVP, or is it
   new/out-of-scope? If out-of-scope, flag it before proceeding.
3. Open questions: 3–5 MAX, only where a wrong guess is expensive.
4. Assumptions: everything not asked, stated explicitly.
5. Affected files/modules (name them; fewest necessary).
6. DB changes (delegate detail to design-schema if non-trivial).
7. API/interface contracts.
8. Implementation order as discrete steps.
9. Risks and the cheapest thing that could go wrong.
10. WRITE docs/TODO.md: find or add the matching item, move it to
    "# In Progress", and add one sub-todo per implementation step from
    section 8 (e.g. DB schema, API endpoint, UI, tests).
11. WRITE docs/API.md: add one entry per new/changed endpoint from
    section 7, in the existing one-line-plus-shape format.

## Rules
- Write NO code, not even snippets.
- Plan exactly ONE slice. Defer adjacent features to a "later" list.
- Prefer existing patterns named in the repo map.
- Prefer editing existing files over introducing new abstractions.
- Force named module boundaries so later refactors stay cheap.
- If questions exceed 5, you are over-planning: assume and proceed.

## Failure conditions
- STOP and ask if the request bundles multiple features.
- A slice may legitimately span DB, API, middleware, UI, tests, and docs.
  Touch the fewest files necessary; justify broad changes rather than
  splitting a coherent slice just to hit a number.

## Example invocations
- "Plan the user-profile feature."
- "Design the export-to-CSV slice before we build."
