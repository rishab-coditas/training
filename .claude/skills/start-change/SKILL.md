---
name: start-change
description: Start a new feature or change in this repository, from request to approved design. Use when someone asks to build a feature, add a module or change behaviour.
---

<!-- Generated from .factory/ by `npm run factory:gen`. Do not edit. -->

# Start a change

1. Pick the lane with the person: feature, bug, ops, refactor, security-patch or poc (`changes/README.md`). A small bug uses the `fix-bug` skill instead.
2. `npm run new:change -- <slug> --lane <lane> --title "<title>"`. It creates `changes/F-<nnn>-<slug>/ticket.md` and the audit log.
3. Fill the ticket's summary and complexity signals, then triage with the `proc-triage-change` skill. The tier decides which files exist and which gates stop for a person (`docs/factory/journey.md`).
4. Product role: `product/requirements.md`, with PR IDs and Given/When/Then criteria. Ask; never invent business facts. Large tier: **stop for the `prd` approval.**
5. UX role, if screens change: `ux/ux-spec.md`.
6. Architect role: `architect/design.md`, one `architect/delta/<module>.md` per module, an ADR if needed, then `dev/tasks.md` with `Depends on:` for each task. QA role: `qa/test.md`. Security role, on a high-risk path: `security/security-tests.md`.
7. `npm run factory:sense -- --all` until clean. **Stop for the person's approval** of the tier's build gates (`npm run factory:status -- F-<n>` lists them), then `npm run factory:advance -- F-<n> building`.
8. Build with the `implement-task` skill; `npm run factory:tasks -- F-<n>` lists the tasks that are ready.
