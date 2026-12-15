---
name: close-change
description: Close a finished change - copy its spec deltas into module specs, archive its folder, update ADRs and verification. Use when every task in changes/F-<n>/tasks.md is merged.
---

<!-- Generated from .factory/ by `npm run factory:gen`. Do not edit. -->

# Close a change

1. Confirm every task in `tasks.md` is ticked and `npm run lint` passes.
2. For each `delta/<module>.md`: apply Added, Changed and Removed to `<module>/spec/requirements.md`. Keep the IDs the delta gave.
3. Add any approved `PR-n` from `proposal.md` to `docs/product/PRD.md`.
4. Mark ADRs from the change `Accepted`.
5. Check `docs/VERIFICATION.md` has a result for each manual check in `test-plan.md`. If one is missing, say so; do not invent it.
6. `git mv changes/F-<n>-<slug> changes/archive/`. Run `npm run lint` again: `check:trace` now checks the merged specs.
