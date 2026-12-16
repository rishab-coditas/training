# Changes in flight

One folder per feature or change that is being built. Module specs describe what is **live**; a change describes what is **coming**, so the two never mix. The full journey, the complexity score and the gates per tier are in [`docs/factory/journey.md`](../docs/factory/journey.md).

## Lifecycle
1. Intake: a PM-tool ticket, with a lane. `proc-triage-change` scores its tier (small, medium, large); the PM confirms.
2. `npm run new:change -- <slug> --lane <lane>` creates `changes/F-<nnn>-<slug>/`.
3. Each role fills its own folder, in stage order. The tier decides which files exist and where people approve.
4. Build task by task. Each task is one pull request; its tests name the `R<n>` from the delta.
5. When the last task is released: deltas go into each module's `spec/requirements.md`, the folder moves to `changes/archive/`, ADR statuses are updated.

## Layout

Each role owns one folder and is its only writer. Requirements are written once (`product/requirements.md` and the deltas); other files reference `R<n>` and `PR-n` instead of restating them.

| File | Owner | Holds | Template |
|---|---|---|---|
| `ticket.md` | PM | PM-tool link, lane, tier, score and signals, state | `ticket.md` |
| `product/requirements.md` | Product | Problem, `BR-<n>` served, `PR-<n>` with Given/When/Then, out of scope, open questions | `proposal.md` |
| `ux/ux-spec.md` | UX | Flows, screens, states, copy | — |
| `ux/ux-review.md` | UX | Built UI against the spec, with e2e screenshots | `ux-review.md` |
| `architect/design.md` | Architect | Modules touched, contract changes, data migration, ADRs, risks | `design.md` |
| `architect/delta/<module>.md` | Architect | Requirements added, changed or removed (existing module), or the spec seed (new module) | `delta.md`, `module-spec.md` |
| `architect/findings.md` | Architect | PoC answer, evidence, recommendation | `findings.md` |
| `dev/tasks.md` | Architect, then dev | Tasks with `Depends on`, each one pull request naming its `R<n>` | `tasks.md` |
| `qa/test.md` | QA | Test layer per `R<n>`, e2e per `PR-n`, manual checks, test data | `test-plan.md` |
| `qa/test-report.md` | QA | Results of runs and manual checks | `test-report.md` |
| `security/security-tests.md` | Security | Threats, the test for each, layer, expected result | `security-tests.md` |
| `devops/release.md` | DevOps | Migrations, config, deploy, smoke checks, rollback | `release.md` |
| `audit/events.jsonl` | Tools only | Append-only event log | — |

`npm run new:change -- <slug> --lane <lane>` creates `ticket.md` and the audit log; `npm run factory:triage -- F-<nnn>` scores the ticket and adds the files its tier and lane need. The full command list is in the [README](../README.md#factory-commands).

## Files per tier

| Tier | Files |
|---|---|
| Small | `ticket.md`, `dev/tasks.md`, a delta if behaviour changes |
| Medium | + `product/requirements.md`, `architect/design.md`, `qa/test.md`, `qa/test-report.md`; `ux/` when the UI changes; `security/` on a high-risk path |
| Large | Every file, plus an ADR for decisions costly to reverse |

## Lanes

The lane is the *kind* of work; the tier is its *size and risk*. Lane rules apply on top of the tier's files.

| Lane | Rule |
|---|---|
| Feature | Files as the tier says |
| Bug | Small: no change folder, only a failing test named after the broken `R<n>`, then the fix. Medium or large: a folder with `ticket.md`, `dev/tasks.md`, `qa/test.md` |
| Ops / infra | An ADR, `dev/tasks.md`, `devops/release.md` |
| Refactor | `ticket.md` says why and which modules; `architect/design.md` from medium up; `dev/tasks.md`. **No delta**: behaviour must not change. Gates: existing tests pass unchanged, no test title removed, coverage not lower; the reviewer checks for behaviour change |
| Security patch | `ticket.md` kept private until released (advisory or CVE reference), `security/security-tests.md`, `dev/tasks.md`, `devops/release.md`. Security role leads; skips sprint planning; production approval still required |
| PoC (spike) | `ticket.md` with a question and a timebox, then `architect/findings.md`. Code lives on its branch or under `poc/F-<nnn>/` and is **never merged**; a "go" becomes a new feature change |

IDs: `F-<nnn>`, three digits, in order, never reused. See [`docs/FACTORY.md`](../docs/FACTORY.md) for the whole flow.
