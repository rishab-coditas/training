---
name: proc-triage-change
description: Score a change's complexity, set its tier and create the role files that tier needs. Use after a ticket is written, and again whenever the design changes a complexity signal.
---

<!-- Generated from .factory/ by `npm run factory:gen`. Do not edit. -->

# Triage a change

1. Fill every row of **Complexity signals** in `changes/F-<n>-<slug>/ticket.md` from the request; ask the person what the request doesn't say. Never leave a guessed value.
2. `npm run factory:triage -- F-<n>`. It scores the signals with `.factory/layout.json`, sets **Tier**, adds the files that tier and lane need, and logs the score.
3. Tell the person the tier, the score breakdown and the gates it brings. The PM confirms with `npm run factory:approve -- F-<n> tier`; an agent never approves.
4. Rescore when design finds a migration, contract change, new dependency or another module. A tier only rises; lowering it needs `factory:approve -- F-<n> tier-down` first.
5. `npm run factory:status -- F-<n>` shows the gates and documents now due.
