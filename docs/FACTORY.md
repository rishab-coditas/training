# Software factory

How work goes from an idea to production in this repository, who owns each step, and which checks stop it when something is missing.

**Rule:** every fact lives in one place, has an ID, an owner, and a check that a machine runs. A rule that only a document states is not enforced.

## Repository map

```
/
├─ docs/
│  ├─ FACTORY.md                 this file
│  ├─ product/                   BRD (BR-n), PRD (PR-n), NFR (NFR-n), OPEN-ASSUMPTIONS (ASM-n)
│  ├─ architecture/              ARCHITECTURE.md: modules, data model, error contract, flows
│  ├─ adr/                       ADR-nnn: decisions costly to reverse
│  ├─ ux/                        research, flows, wireframes, design system
│  ├─ qa/                        test strategy
│  ├─ ops/                       environments, runbooks
│  ├─ security/                  threat model, data classification
│  └─ VERIFICATION.md            automated runs and manual checks, with results
├─ changes/                      F-nnn-<slug>/: one folder per change in flight; archive/ when done
├─ .factory/                     SOURCE of every AI tool's instructions (edit here)
│  ├─ rules/                     always-on rules: project, specs, code, git, security
│  ├─ roles/                     product, ux, architect, developer, qa, devops, security, reviewer
│  ├─ skills/                    start-change, implement-task, fix-bug, close-change, new-module
│  └─ templates/                 proposal, design, delta, tasks, test-plan, release, adr, module-spec, runbook
├─ AGENTS.md  CLAUDE.md          GENERATED from .factory/
├─ .claude/ .agents/ .cursor/    GENERATED from .factory/ (except .claude/settings*.json)
├─ shared/  server/  client/     code; each module holds spec/, tests/, TASKS.md
├─ .github/workflows/ci.yml      every machine gate, on push and pull request
├─ scripts/                      check-trace, factory-gen, new-change
└─ TASKS.md                      phase 0 and module build order (history)
```

## Document layers

| Question | Where | IDs |
|---|---|---|
| Why build it | `docs/product/BRD.md` | `BR-n` |
| What users can do | `docs/product/PRD.md` | `PR-n` |
| Constraints on everything | `docs/product/NFR.md` | `NFR-n` |
| How each module behaves (the FRD) | `<module>/spec/requirements.md` | `R<n>` per module |
| Why a costly choice was made | `docs/adr/` | `ADR-nnn` |
| What is coming | `changes/F-nnn-<slug>/` | `F-nnn` |

There is no separate FRD: it would be a second copy of the module specs and would drift.

**Trace chain:** `BR-n` → `PR-n` → module `R<n>` → unit/HTTP/DB test titled `R<n> …` → e2e journey tagged `@PR-n` → release. Today `check-trace` enforces the `R<n>` → test link.

## Personas

| Persona | Owns | Folder | Gate |
|---|---|---|---|
| Product / BA | BRD, PRD, proposals | `docs/product`, `changes/*/proposal.md` | Each PR-n names a BR-n; each has Given/When/Then |
| UX | Flows, wireframes, design system, copy | `docs/ux`, `changes/*/ux` | Each screen lists empty, loading, error, denied states |
| Architect | Design, ADRs, contract, data model, tasks | `docs/architecture`, `docs/adr`, `changes/*/design.md` | Contract compiles; new dependency has an ADR |
| Dev | Code, unit/HTTP/DB tests | `shared`, `server`, `client` | lint, typecheck, test, coverage, `check-trace`, test:db, build |
| QA | Test strategy, e2e, manual checks | `docs/qa`, `changes/*/test-plan.md`, `docs/VERIFICATION.md` | e2e per PR-n; manual results recorded |
| DevOps / SRE | Environments, pipelines, runbooks | `docs/ops`, `changes/*/release.md` | Migration dry run, smoke after deploy |
| Security | Threat model, data handling | `docs/security` | Dependency and secret scans; PII guard tests |

## Flow

| # | Stage | Output | Machine check | Human |
|---|---|---|---|---|
| 0 | Intake | Issue with a lane | — | Picks the lane |
| 1 | Discovery | `proposal.md`, BR-n | — | — |
| 2 | Requirements | PR-n with acceptance criteria | PR → BR trace | **Approves PRD** |
| 3 | UX | Flows, wireframes, copy | States listed | **Approves design** (with 4) |
| 4 | Design | `design.md`, `delta/<module>.md`, ADR, contract change | Contract compiles | (same approval) |
| 5 | Plan | `tasks.md`, one pull request per task | Every delta R has a task | — |
| 6 | Build | Failing test named `R<n>`, then code | lint, typecheck, test, trace, test:db, build | — |
| 7 | Review | Review by a fresh-context reviewer and security | Scans | **Merges** |
| 8 | Verify | e2e on the built stack; manual checks recorded | e2e | — |
| 9 | Release | Image, staging, smoke | Smoke checks | **Approves production** |
| 10 | Close | Deltas copied into specs; folder archived | `check-trace` on final specs | — |
| 11 | Feedback | Incidents and metrics become new intake | — | — |

Lanes (feature, small change, bug, ops) decide which stages run: see [`changes/README.md`](../changes/README.md).

## Harness layer

`.factory/` is the only place agent instructions are written. `npm run factory:gen` writes each tool's format; `npm run lint` runs `factory:check`, which fails when a generated file is missing, edited by hand, or no longer produced.

| `.factory/` | Claude Code | Codex | Cursor |
|---|---|---|---|
| `rules/` | `CLAUDE.md` | `AGENTS.md` | `AGENTS.md`, `.cursor/rules/*.mdc` (rules with `globs` apply to those paths only) |
| `skills/` | `.claude/skills/<name>/SKILL.md` | `.agents/skills/<name>/SKILL.md` | `.agents/skills/<name>/SKILL.md` |
| `roles/` | `.claude/agents/<name>.md` (sub-agents) | `.agents/skills/role-<name>/SKILL.md` | same as Codex |

Hooks are not portable between tools, so every gate is a command (`npm run lint`, `npm test`, …), never a hook only one tool runs. A new tool means a new block in `scripts/factory-gen.mjs`, not new hand-written files.

## Not built yet
- CI has run only locally. `.github/workflows/ci.yml` runs lint, format, build, typecheck, unit and database tests on every push and pull request, but has not run on GitHub yet.
- Playwright e2e (`e2e/`), staging, a deploy pipeline.
- `PRD.md`; the PR → BR and R → PR links in `check-trace`.
- Moving `docker-compose.yml`, Dockerfiles and `proxy/` into `infra/`: waits until Compose can be run to prove the move.
- Who may branch and push autonomously: not decided.
- Module-level changes: a `module.json` manifest feeding import boundaries, an `index.ts` public surface, `PR-n` on each requirement, response shapes in `shared/src/api.ts`, a route test per module, open work as numbered gaps in place of module `TASKS.md`, nested per-module rules, and a conformance check.
