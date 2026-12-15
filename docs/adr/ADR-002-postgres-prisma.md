# ADR-002: PostgreSQL 16 with Prisma

**Status:** Accepted (2026-12-14)

## Context
The card pool needs guarantees the database must enforce: one open assignment per card and per visit, even when two receptionists scan at once.

## Decision
PostgreSQL 16. Schema and migrations via Prisma (`server/prisma/schema.prisma` is authoritative).

## Consequences
- The card-issue race is closed by partial unique indexes, proven by `cards.db.test.ts`.
- Jobs can use the same database (ADR-003), so on-prem runs one datastore.
