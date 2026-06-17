---
name: hunt-bug
description: Use when debugging an error, investigating a stack trace, a failing test, or "why is this broken". Produces root cause and the minimal fix from logs and changed files.
---

# Hunt Bug

## Purpose
Find the root cause of a specific failure, not a symptom patch.

## Inputs
- Error message / stack trace / failing test output.
- Recently changed files (read these first).

## Outputs
1. Root cause (the actual mechanism, not the symptom).
2. Why it happened now (what changed).
3. Minimal fix.
4. One prevention step (test or guard).
5. UPDATE docs/TODO.md: if this bug corresponds to an existing
   In Progress sub-todo, check it off. Otherwise leave TODO.md alone —
   don't create entries for ad-hoc bug fixes.

## Rules
- Form a hypothesis before editing anything.
- Change the fewest lines that fix the root cause.
- Do not refactor while fixing; note refactors separately.
- If you cannot reproduce or locate it, say so and list what you ruled out.

## Failure conditions
- STOP guessing after 2 failed hypotheses; report findings and ask.
- STOP if the "fix" requires broad changes; escalate to plan-feature.

## Example invocations
- "Debug this 500 from the logs."
- "Why is the auth test failing after my last change?"
