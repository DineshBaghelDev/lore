---
name: refactor-safe
description: Use when restructuring code without changing behavior, "clean up", extract a module, or reduce complexity. Behavior-preserving changes only, in small reviewable steps.
---

# Refactor Safe

## Purpose
Improve structure without changing observable behavior.

## Inputs
- Target file/module and the smell being addressed.
- Existing tests (must pass before and after).

## Outputs
- Restructured code, behavior unchanged.
- Note of what moved and why; nothing renamed gratuitously.

## Rules
- Behavior must not change. Tests green before AND after.
- One refactor type at a time (extract, rename, OR move — not all).
- No feature changes mixed in.
- Delete dead code uncovered by the refactor; don't preserve it.
- If tests are missing for the target, request write-tests FIRST.

## Failure conditions
- STOP if no tests cover the target; do not refactor blind.
- STOP if the refactor starts changing behavior; that's a feature.

## Example invocations
- "Extract the pricing logic into its own module."
- "Reduce the complexity in checkout.ts without changing behavior."
