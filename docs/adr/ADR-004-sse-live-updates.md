# ADR-004: Server-Sent Events for live updates

**Status:** Accepted (2026-12-14)

## Context
Reception needs the card counter, the waiting queue and alerts to update without reloading.

## Decision
Server-Sent Events from Express (`/api/notifications/stream`). Updates flow one way, server to browser.

## Consequences
- Works through the nginx proxy with plain HTTP; no WebSocket server.
- Client actions still go through normal API calls.
