# ADR-006: Docker Compose on one on-prem VM

**Status:** Accepted (2026-12-14)

## Context
The system holds candidate personal data and must work on the office network. See the on-prem constraints in [`NFR.md`](../product/NFR.md).

## Decision
Docker Compose on one VM, services `client`, `server`, `postgres` and `proxy` (nginx), reachable only on the office LAN.

## Consequences
- No cloud dependencies at runtime; Google Sheets sync is optional and off by default.
- One VM is a single point of failure. The fallback is the paper register plus backfill ([runbook](../ops/runbooks/server-down.md)).
- Compose has not been run yet: Docker is not on the build machine.
