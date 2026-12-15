# ADR-003: pg-boss for background jobs

**Status:** Accepted (2026-12-14)

## Context
No-show release, overdue-card alerts, sheet sync and the retention purge run on a schedule. The deployment is one on-prem VM (ADR-006).

## Decision
pg-boss, a queue stored in PostgreSQL.

## Consequences
- No Redis to install, back up or monitor on-prem.
- Job throughput is bounded by Postgres; fine for this volume (30 cards, one office).
