---
name: write-tests
description: Use when writing tests for new or changed behavior, "add tests", or covering a slice just built. Tests changed behavior only; avoids brittle and over-mocked tests.
---

# Write Tests

## Purpose
Cover the behavior this slice changed — no more.

## Inputs
- The diff or list of changed files/behaviors.

## Outputs
- Unit tests for changed logic.
- Integration test for the slice's main path + key edge cases.
- UPDATE docs/TODO.md: check off the "tests" sub-todo under the
  In Progress item once the tests are written and passing.

## Rules
- Test behavior that changed; do not backfill unrelated coverage.
- Prefer real objects; mock only true external boundaries.
- No snapshot tests of volatile output.
- Each test names the behavior it protects.

## Failure conditions
- STOP if asked to chase a coverage % rather than behavior.
- STOP if testing requires changing production code; flag it instead.

## Example invocations
- "Add tests for the slice we just built."
- "Test the edge cases in the CSV export."
