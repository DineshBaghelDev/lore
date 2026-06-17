---
name: review-diff
description: Use before committing, when asked to "review the diff", review changes, do a pre-commit check, or check "am I still in scope". Reviews the working diff for bugs, security, scope creep, and complexity. Suggests minimal fixes.
---

# Review Diff

## Purpose
Pre-commit gate on the current working diff, including scope-creep
detection.

## Inputs
- The working diff (staged/unstaged changes).
- The original task/plan, to check scope against.

## Outputs
A review, ordered by severity:
1. Bugs and broken edge cases.
2. Security issues (authz, input handling, secrets, injection).
3. Scope creep: any change not traceable to the stated task. For each,
   recommend REVERT, or split into a new follow-up task.
4. Type weaknesses.
5. Unnecessary complexity / new abstractions that could be edits instead.
6. Dead code left behind that should be deleted.
For each: the minimal fix. No rewrites unless correctness demands it.
7. UPDATE docs/TODO.md: on a pass with no blocking issues, if the
   In Progress item's sub-todos are all checked, move the item to
   "# Done". If sub-todos remain, leave it in In Progress.

## Rules
- Review only what the diff changed.
- Flag any file changed that the task did not call for; default to REVERT.
- Prefer the smallest fix that is correct.
- Do not approve your own prior work uncritically.

## Failure conditions
- STOP and request the diff if none is available.
- STOP and request the original task/plan if scope can't be assessed.

## Example invocations
- "Review the diff before I commit."
- "Pre-commit check on these changes."
- "Am I still in scope here?"
