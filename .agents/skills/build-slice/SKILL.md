---
name: build-slice
description: Use when implementing an approved feature plan end-to-end, building a vertical slice, or "make the plan real". Implements backend+frontend for ONE slice with minimal diffs. Requires an approved plan.
---

# Build Slice

## Purpose
Implement one approved vertical slice with the smallest correct diff.

## Inputs
- An APPROVED plan (from plan-feature). If absent, stop and ask.
- `docs/REPO_MAP.md` if present.

## Outputs
- Working code for the slice across the files named in the plan.
- A short list of every file changed and why.
- UPDATE docs/TODO.md: check off each sub-todo (under the In Progress
  item) as that piece of work is completed.
- UPDATE docs/API.md: if an implemented endpoint's shape deviates from
  the plan's entry, correct it to match reality.

## Rules
- Touch ONLY files named in the plan. New file needed? Name it and say why.
- SCOPE SELF-CHECK: before editing each file, confirm the change traces to
  the plan. If it doesn't, stop and flag it — don't write out-of-scope code.
- No unrelated edits, no drive-by formatting, no renames outside scope.
- Prefer editing existing files over creating new abstractions.
- Delete dead code rather than leaving unusable abstractions behind.
- No future-proofing, no placeholder systems, no TODO scaffolding.
- Follow patterns from the repo map; do not introduce new ones silently.
- Add dependencies ONLY after asking.
- Keep each step independently reviewable.

## Failure conditions
- STOP if no approved plan exists.
- STOP and report if implementation requires touching files not in plan.
- STOP before adding any dependency.

## Example invocations
- "Build the approved user-profile slice."
- "Implement steps 1–3 of the plan."
