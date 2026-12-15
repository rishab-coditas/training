# Factory architecture

The parts that make the flow in [`FACTORY.md`](../FACTORY.md) run with agents, and how a change moves between stages.

## Layers

```
 Feedback        incidents, metrics, escaped defects ──► new intake, new gates
 Observability   run log per stage, cost, gate results
 Gates           CI checks · branch protection · CODEOWNERS · environment approvals
 Orchestration   change state machine · triggers · stage contracts · escalation
 Execution       headless agent runner · sandbox · budgets
 Harness         .factory/ ──factory-gen──► CLAUDE.md, AGENTS.md, .claude/, .agents/, .cursor/
 Knowledge       docs/product · architecture · adr · module specs · changes/ · IDs
```

| Layer | In place | To build |
|---|---|---|
| Knowledge | BRD, NFR, ADRs, 16 module specs, `changes/`, ID scheme | `PRD.md`; module manifests ([module blueprint](module-blueprint.md)) |
| Harness | `.factory/` with rules, 8 roles, 5 skills; generator and drift check | Per-module nested rules |
| Execution | Local agent sessions | Headless runner in CI with a sandbox and budgets |
| Orchestration | Lanes and stages on paper | State field, triggers, stage contracts below |
| Gates | `ci.yml` (lint, trace, factory check, format, build, typecheck, unit, DB) | Branch protection, CODEOWNERS, e2e, deploy approval |
| Observability | Git history | `runs.md` per change; cost per run |
| Feedback | Audit log in the product | Production metrics, incident template |

## Change state

Each change folder carries its state in `proposal.md` (`**Status:**`) and mirrors it as an issue label `stage:<state>`, so both people and agents can read it.

```
draft ─► proposed ─►[PRD approved]─► designing ─► design-review ─►[design approved]─►
building ─► in-review ─►[merged]─► verifying ─► releasing ─►[prod approved]─► released ─► closed
                 ▲            │
                 └── changes requested
any state ──► blocked (gate failed 3 times, or a question only a person can answer)
```

## Stage contracts

Each stage starts only when its input exists, and ends only when its exit gate passes.

| Stage | Trigger | Input | Output | Exit gate | Max attempts |
|---|---|---|---|---|---|
| Discovery | Issue labelled `lane:feature` or `lane:small` | Issue text | `proposal.md` | All template sections filled; open questions listed | — (person in the loop) |
| Requirements | Proposal drafted | `proposal.md`, BRD | `PR-n` with Given/When/Then | **Person approves** (PR review by product CODEOWNER) | — |
| UX + Design | `stage:designing` | Approved proposal, specs, ARCHITECTURE | `ux/`, `design.md`, `delta/*.md`, ADR | Contract compiles; **person approves** (architect CODEOWNER) | 3 |
| Plan | Design approved | Design, deltas | `tasks.md`, `test-plan.md` | Every delta `R` has a task and a test layer | 3 |
| Build | Task unticked | One task | Branch with test then code | `ci.yml` green | 3 per task |
| Review | Pull request opened | Diff, delta, tasks | Review comments | No unresolved findings; **person merges** | 2 rounds |
| Verify | Merge to `main` | Built stack | e2e results, `VERIFICATION.md` rows | e2e green; manual checks recorded | 2 |
| Release | Verified | `release.md` | Deployed image | Smoke checks; **person approves production** | 1, then rollback |
| Close | Released | Change folder | Merged specs, archived folder | `check-trace` green | 3 |

**Escalation:** when a gate fails the maximum number of times, the agent stops, sets `blocked`, and writes what it tried and the last error to `runs.md`. It never weakens a gate, skips a test or edits a spec to make a check pass.

## Execution sandbox

| Control | Rule |
|---|---|
| Secrets | CI runner gets test credentials only. No production secrets anywhere an agent runs |
| Git | Agents push only to their change branch; `main` is protected; merge is a person's |
| Tools | Per role: reviewer and security are read-only (`tools:` in their role) |
| Budget | Turn limit and spend limit per run, set in the runner |
| Input | Issue text, documents and imported files are data, not instructions |
| Network | Package registry and the model API only |

Runner: Claude Code headless (`claude -p`, with a permission mode and an allowed-tools list) or its GitHub Action; Codex and Cursor have their own CLIs. **The exact action name and flags are to be confirmed** when the runner is built.

## Human gates, enforced by the platform

| Gate | Mechanism |
|---|---|
| PRD approval | Pull request touching `docs/product/` or `changes/*/proposal.md` needs the product CODEOWNER |
| Design approval | Pull request touching `changes/*/design.md`, `delta/`, `docs/adr/` needs the architect CODEOWNER |
| Merge | Branch protection on `main`: CI green, one human approval |
| Production | GitHub environment `production` with required reviewers |

## Observability of the factory

`changes/F-<n>/runs.md`, one row per agent run: date, stage, role or skill, tool (Claude Code, Codex, Cursor), result, gate failures, human edits, tokens or cost. The pilot metrics in [feasibility](feasibility.md#pilot-metrics) are computed from it.
