---
name: design-schema
description: Use when designing or changing a database schema, adding tables/columns, planning migrations, or defining RLS/access rules. Produces minimal schema and migration plan. Writes no application code.
---

# Design Schema

## Purpose
Design the smallest schema change that supports the current slice.

## Inputs
- The approved feature plan or a direct schema request.
- Existing schema/migration files (read them first).

## Outputs
1. Entities and fields for THIS slice only.
2. Indexes justified by an actual query.
3. RLS / access requirements per table.
4. Forward migration + rollback outline.
5. Data-backfill note if existing rows are affected.
6. WRITE docs/DB.md: add/update the entry for each new or changed table
   (columns + RLS summary), matching the existing format.

## Rules
- Only entities the current slice needs. No speculative tables/columns.
- Every index must name the query that needs it.
- Never write a destructive migration without an explicit rollback.
- Surface any migration that locks or rewrites large tables.

## Failure conditions
- STOP before any DROP/destructive change; require explicit approval.
- STOP if asked to model entities beyond the current slice.

## Example invocations
- "Design the schema for saved searches."
- "What migration does adding soft-delete to orders need?"
