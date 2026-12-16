# ADR-009: PM-tool integration: connector skills now, an adapter for scheduled jobs

**Status:** Proposed

## Context
The PM layer (roadmap step 10) turns meeting transcripts into tickets, syncs change states, plans capacity and sends daily status reports. It must call a PM tool, a transcript source and a mail service. Setup questions INT-1 to INT-5 choose them; none is answered. NFR-1 forbids cloud dependencies at **runtime** of the product. The PM layer is development tooling that runs on the factory runner, never inside the product, so a hosted PM tool does not break NFR-1.

## Decision
To be decided by the PM with DevOps. Proposed: two paths.

- **Interactive work, now:** skills (`pm-*`, `proc-pick-task`) use the connectors (MCP servers) the person has connected: PM tool, email, drive, chat. A person is present to confirm every send and write. Built.
- **Scheduled jobs, later** (the 09:30 DSR collection, the 10:30 roll-up, ticket sync): no person is present and no personal connector is available, so they need one adapter interface (`listTickets`, `upsertTicket`, `setStage`, `addComment`, `logTime`) with one implementation per tool, chosen by INT-1, running on the runner with a service credential whose environment variable comes from the setup answers (`factory:validate --probe` checks it).

## Alternatives considered
- **Calling each tool's API from the skills directly.** Faster to start; every skill then knows every tool, and changing tool means rewriting skills.
- **Connectors only.** Enough while a person drives; a scheduled job has no person's connector to use, so the runner still needs the adapter.
- **Adapter only.** Every interactive request would need a service credential and code per tool before anyone could use it.

## Consequences
- Needs: the PM tool, a bot user and API credential, and a test project to bootstrap against.
- ProofHub has no sprint object and no webhooks: sprints map to task lists, and sync polls within its 25 requests per 10 seconds.
- The PM-tool bootstrap (setup phase 7) and scheduled DSRs wait on the adapter; on-demand DSRs, ticket updates, blockers, resource requests, leave and meeting-to-tickets work now through connectors.
