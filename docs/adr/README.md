# Architecture decision records

One file per decision that is costly to reverse: a framework, a datastore, a hosting choice, a security model. Owner: architect.

- Name: `ADR-<nnn>-<slug>.md`, numbered in order, never reused. Template: [`.factory/templates/adr.md`](../../.factory/templates/adr.md).
- Status is `Proposed`, `Accepted`, `Superseded by ADR-<n>` or `Rejected`. A superseded ADR stays; it is the history.
- A new dependency or infra component needs an ADR in the same change (`changes/F-<n>/`).
- `docs/architecture/ARCHITECTURE.md` says *what* is used and links here for *why*.

| ADR | Decision | Status |
|---|---|---|
| [001](ADR-001-express-api-next-ui.md) | Business rules in an Express API; Next.js is UI only | Accepted |
| [002](ADR-002-postgres-prisma.md) | PostgreSQL 16 with Prisma | Accepted |
| [003](ADR-003-pg-boss-jobs.md) | pg-boss for background jobs, no Redis | Accepted |
| [004](ADR-004-sse-live-updates.md) | Server-Sent Events for live updates | Accepted |
| [005](ADR-005-shared-zod-contract.md) | zod request schemas shared by server and client | Accepted |
| [006](ADR-006-compose-on-prem-vm.md) | Docker Compose on one on-prem VM, LAN only | Accepted |
| [007](ADR-007-signed-qr-identity.md) | Identity by signed QR invite, photo ID fallback, no SMS | Accepted |
| [008](ADR-008-agent-branch-and-push-policy.md) | Where agents create branches and push (A: only in CI, B: `agent/*` anywhere) | Proposed |
| [009](ADR-009-pm-tool-integration.md) | PM-tool integration: connector skills now, an adapter for scheduled jobs | Proposed |
| [010](ADR-010-playwright-e2e.md) | Playwright for end-to-end journeys | Proposed |
