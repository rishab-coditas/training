# ADR-001: Business rules in an Express API; Next.js is UI only

**Status:** Accepted (2026-12-14)

## Context
Card allocation, verification and audit rules must hold no matter which screen (kiosk, reception, TA portal) calls them, and must be testable without a browser.

## Decision
All business rules live in the Express server (`server/`). The Next.js app (`client/`) renders UI and calls `/api/*`; it has no business logic in route handlers.

## Consequences
- Two deployable services instead of one.
- Server rules are unit-tested with injected fakes (`createContainer`), independent of the UI.
- The client depends on the HTTP contract (see ADR-005).
