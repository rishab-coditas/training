---
name: pm-resource-request
description: Request a resource the work needs - a person or skill, access, a licence, hardware, cloud capacity or budget - as a tracked request with an approver. Use when someone needs something they can't get themselves.
---

<!-- Generated from .factory/ by `npm run factory:gen`. Do not edit. -->

# Request a resource

1. Collect: what, why (the change or ticket it unblocks), by when, cost or effort if known, and who approves (the TEAM-2 owner or the person's lead).
2. A new service, dependency or cloud resource for the product needs an ADR first (`docs/adr/`). Say so, and stop until one is proposed.
3. PM tool: create a ticket of the team's request type, or a task labelled `resource-request`, linked to what it unblocks.
4. Send the approver the request and the link by email or chat, after showing it.
5. If work is waiting on it now, also raise a blocker (`pm-raise-blocker`) that points at the request.
