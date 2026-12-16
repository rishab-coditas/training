---
name: close-change
description: Close a released change - copy its spec deltas into module specs, update the PRD, ADRs and verification, and archive its folder. Use when a change is released and every task in dev/tasks.md is merged.
---

<!-- Generated from .factory/ by `npm run factory:gen`. Do not edit. -->

# Close a change

1. `npm run factory:status -- F-<n>`: the state must be `released` and every task ticked.
2. For each `architect/delta/<module>.md`: apply Added, Changed and Removed to `<module>/spec/requirements.md`. Keep the IDs the delta gave.
3. Add each approved `PR-n` from `product/requirements.md` to `docs/product/PRD.md`.
4. Mark ADRs from the change `Accepted`.
5. Check `docs/VERIFICATION.md` has a result for each manual check in `qa/test.md`. If one is missing, say so; do not invent it.
6. `npm run factory:close -- F-<n>`: it logs the close and moves the folder to `changes/archive/`. Run `npm run lint`: `check:trace` now checks the merged specs.
