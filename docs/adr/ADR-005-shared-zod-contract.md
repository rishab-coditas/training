# ADR-005: zod request schemas shared by server and client

**Status:** Accepted (2026-12-15)

## Context
Client and server defined request shapes separately, and five client types allowed values the server rejects.

## Decision
Every request body and query is a zod schema in `shared/src/api.ts`. The server validates with it; the client checks its bodies with `satisfies <Body>`.

## Consequences
- A contract change fails typecheck on whichever side is out of date.
- `shared` now has a runtime dependency on zod, bundled into the client.
- Response shapes are not in the contract yet.
