---
name: start-change
description: Start a new feature or change in this repository, from request to approved design. Use when someone asks to build a feature, add a module or change behaviour.
---

<!-- Generated from .factory/ by `npm run factory:gen`. Do not edit. -->

# Start a change

1. Pick the lane with the person: feature, small change, bug, or ops (`changes/README.md`). For a bug, use the `fix-bug` skill instead.
2. Run `npm run new:change -- <slug>`. It prints the folder, `changes/F-<nnn>-<slug>/`.
3. Proposal (product role): fill `proposal.md`. Ask; never invent business facts. **Stop for the person's approval.**
4. UX (ux role), if screens change: fill `ux/`.
5. Design (architect role): `design.md`, one `delta/<module>.md` per module, an ADR if needed, then `tasks.md` and, with the qa role, `test-plan.md`. **Stop for the person's approval.**
6. Build each task with the `implement-task` skill.

A small change skips 4 and writes a short proposal. An ops change writes an ADR, `tasks.md` and `release.md`.
