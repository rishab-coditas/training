# Software factory

How work goes from an idea to production in this repository, who owns each step, and which checks stop it when something is missing.

**Rule:** every fact lives in one place, has an ID, an owner, and a check that a machine runs. A rule that only a document states is not enforced.

**Feasibility:** an agent-run factory is feasible here for design, build, review and verify (autonomy L3–L4) once CI and branch protection run on GitHub. Discovery, UX and production release stay human-approved. Unattended idea-to-production is not feasible yet. Details and evidence: [feasibility](factory/feasibility.md).

| Blueprint chapter | Covers |
|---|---|
| [Setup journey](factory/setup-journey.md) | Installing the factory: who takes part, phases, prerequisites, the full question list by session, greenfield vs brownfield |
| [Setup reference](factory/setup.md) | What the answers generate, the config file, integration endpoints, how the kit is installed |
| This file | Repository map, document layers, personas, flow, harness, roadmap |
| [Feasibility](factory/feasibility.md) | Autonomy level per stage, evidence from this repo, pilot metrics, F-001 pilot, risks, open decisions |
| [Factory architecture](factory/architecture.md) | Layers, change state machine, stage contracts, escalation, sandbox, human gates, run log |
| [Module blueprint](factory/module-blueprint.md) | Module anatomy, `module.json`, boundaries, spec anatomy, migration of the 16 modules |
| [Delivery](factory/delivery.md) | Playwright e2e, pipelines, environments, infra, release and rollback |
| [Journey](factory/journey.md) | One feature end to end: complexity score, tiers, role-owned change folder, files and human gates per tier, a worked example |
| [Skills](factory/skills.md) | Skill layers, split criteria (interdependency, frequency, redundancy), full catalogue, anatomy, mining and evals |
| [DevOps setup](factory/devops.md) | Where each part runs, whether Terraform is needed, CDN vs container for the front end, CI runners and cloud login |
| [Git strategy](factory/git.md) | Branching, merge method, when agents commit and push, message rules; the recommended choices and what enforces each |
| [Context strategy](factory/context.md) | When to compact, clear or hand off; the 60% hand-off to a new session and the hooks behind it |
| [Controls](factory/controls.md) | Session approval gates, sensors on every written file, the per-change audit log |
| [Project management](factory/project-management.md) | PM-tool adapter, meeting → tickets, team and capacity, grooming, sprint planning, ticket picker, DSRs by email |

## Repository map

```
/
├─ docs/
│  ├─ FACTORY.md                 this file: the blueprint's index
│  ├─ factory/                   blueprint chapters: setup journey, setup, feasibility, architecture, module blueprint,
│  │                             delivery, journey, skills, controls, project management
│  ├─ product/                   BRD (BR-n), PRD (PR-n), NFR (NFR-n), OPEN-ASSUMPTIONS (ASM-n)
│  ├─ architecture/              ARCHITECTURE.md: modules, data model, error contract, flows
│  ├─ adr/                       ADR-nnn: decisions costly to reverse
│  ├─ ux/                        research, flows, wireframes, design system
│  ├─ qa/                        test strategy
│  ├─ ops/                       environments, runbooks
│  ├─ security/                  threat model, data classification
│  └─ VERIFICATION.md            automated runs and manual checks, with results
├─ changes/                      F-nnn-<slug>/: one folder per change in flight, one subfolder per role; archive/ when done
├─ .factory/                     SOURCE of every AI tool's instructions (edit here)
│  ├─ factory.config.json        setup answers: integrations, team, process, stack (written by setup; no secrets)
│  ├─ rules/                     always-on rules: project, specs, code, git, security
│  ├─ roles/                     product, ux, architect, developer, qa, devops, security, reviewer
│  ├─ skills/                    today: start-change, implement-task, fix-bug, close-change, new-module
│  │                             target: <layer>/<name>/ for process, pm, domain, recipe, quality, ops, stack, meta
│  └─ templates/                 proposal, design, delta, tasks, test-plan, release, adr, module-spec, module.json, runbook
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
| PM / scrum master | Backlog, sprints, capacity, ceremonies, DSRs | PM tool (see [project management](factory/project-management.md)) | Definition of Ready at planning; tickets created only after PM approval |
| Product / BA | BRD, PRD, proposals | `docs/product`, `changes/*/product/requirements.md` | Each PR-n names a BR-n; each has Given/When/Then |
| UX | Flows, wireframes, design system, copy | `docs/ux`, `changes/*/ux` | Each screen lists empty, loading, error, denied states |
| Architect | Design, ADRs, contract, data model, tasks | `docs/architecture`, `docs/adr`, `changes/*/design.md` | Contract compiles; new dependency has an ADR |
| Dev | Code, unit/HTTP/DB tests | `shared`, `server`, `client` | lint, typecheck, test, coverage, `check-trace`, test:db, build |
| QA | Test strategy, e2e, manual checks | `docs/qa`, `changes/*/qa/test.md`, `docs/VERIFICATION.md` | e2e per PR-n; manual results recorded |
| DevOps / SRE | Environments, pipelines, runbooks | `docs/ops`, `changes/*/release.md` | Migration dry run, smoke after deploy |
| Security | Threat model, data handling, security test instructions | `docs/security`, `changes/*/security/security-tests.md` | Security tests written at planning; scans; code review only on high-risk paths |

## Flow

| # | Stage | Output | Machine check | Human |
|---|---|---|---|---|
| 0 | Intake | Ticket in the PM tool (from a request or a meeting transcript) with a lane | Duplicate check | Picks the lane; approves meeting tickets |
| 1 | Discovery | `product/requirements.md`, BR-n | — | — |
| 2 | Requirements | PR-n with acceptance criteria | PR → BR trace | **Approves PRD** |
| 3 | UX | Flows, wireframes, copy | States listed | **Approves design** (with 4) |
| 4 | Design | `architect/design.md`, `architect/delta/<module>.md`, ADR, contract change | Contract compiles | (same approval) |
| 5 | Plan | `dev/tasks.md`, one pull request per task | Every delta R has a task | — |
| 6 | Build | Failing test named `R<n>`, then code | lint, typecheck, test, trace, test:db, build | — |
| 7 | Review | Review by a fresh-context reviewer and security | Scans | **Merges** |
| 8 | Verify | e2e on the built stack; manual checks recorded | e2e | — |
| 9 | Release | Image, staging, smoke | Smoke checks | **Approves production** |
| 10 | Close | Deltas copied into specs; folder archived | `check-trace` on final specs | — |
| 11 | Feedback | Incidents and metrics become new intake | — | — |

Lanes (feature, bug, ops, refactor, security patch, PoC) decide which stages run; the complexity tier (small, medium, large) decides which files are written and where people approve. See [journey](factory/journey.md) and [`changes/README.md`](../changes/README.md).

## Harness layer

`.factory/` is the only place agent instructions are written. `npm run factory:gen` writes each tool's format; `npm run lint` runs `factory:check`, which fails when a generated file is missing, edited by hand, or no longer produced.

| `.factory/` | Claude Code | Codex | Cursor |
|---|---|---|---|
| `rules/` | `CLAUDE.md` | `AGENTS.md` | `AGENTS.md`, `.cursor/rules/*.mdc` (rules with `globs` apply to those paths only) |
| `skills/` | `.claude/skills/<name>/SKILL.md` | `.agents/skills/<name>/SKILL.md` | `.agents/skills/<name>/SKILL.md` |
| `roles/` | `.claude/agents/<name>.md` (sub-agents) | `.agents/skills/role-<name>/SKILL.md` | same as Codex |

Every gate is a command (`npm run lint`, `npm test`, `npm run factory:sense`, …). Hooks may call those commands for early feedback and in-session approval gates, but CI or the platform always enforces the same rule again, because hooks are not portable between tools. See [controls](factory/controls.md). A new tool means a new block in `scripts/factory-gen.mjs`, not new hand-written files.

## Pending

Built pieces wait on these. Each row says what unblocks it.

| Item | Blocked by | Unblocks when | Roadmap |
|---|---|---|---|
| PM layer, scheduled part: DSR jobs, ticket sync, PM-tool bootstrap, capacity | No adapter, service credential or scheduler (on-demand skills work through connectors) | [ADR-009](adr/ADR-009-pm-tool-integration.md) accepted and INT-1 answered | 10 |
| Headless runner and parallel worktrees | Branch and push policy for agents | [ADR-008](adr/ADR-008-agent-branch-and-push-policy.md) accepted (AI-4) | 8 |
| `check-modules` (module boundaries) | No `module.json` manifests in the 16 modules | Module migration writes them | 3 |
| End-to-end journeys | No browser test tool | [ADR-010](adr/ADR-010-playwright-e2e.md) accepted | 5 |

## Roadmap

What turns this blueprint into a running factory, in order. Each step is a change through `changes/`.

| # | Step | Unblocks | State |
|---|---|---|---|
| 0 | Setup: `factory-setup` skill, `factory.config.json`, generator reads the config ([setup journey](factory/setup-journey.md)) | Every later step is configured, not hand-written | Built: `factory:scan`, `init`, `config`, `validate`; `factory:gen` reads the config (question list, CODEOWNERS, hooks). Questions not answered yet |
| 1 | Run `ci.yml` on GitHub; branch protection on `main` | Every gate becomes mandatory | Workflow written; passed in a clean local copy |
| 2 | Decide autonomy (A: agents push only inside CI, B: repo exception) and gate owners; add CODEOWNERS | Stages 6–7 at L4; human gates enforced | Open |
| 3 | Module migration: manifests, `check-modules`, boundary fixes, `G<n>` gaps, no `TASKS.md` ([plan](factory/module-blueprint.md#migration-of-the-16-modules)) | Agents can work one module at a time | Blueprint only |
| 4 | Pilot F-001 (VI7) through every stage, with the audit log | Go / no-go on the metrics | Blueprint only |
| 5 | Playwright `e2e/` with three journeys; `e2e.yml` | Stage 8 at L4 | Blueprint only |
| 6 | Response shapes in `shared/src/api.ts`; route tests for the 36 untested requirements | Contract and HTTP gates | Blueprint only |
| 7 | `PRD.md` drafted from the specs; `PR` links in `check-trace` | Full BR → PR → R → test chain | Blueprint only |
| 8 | Runner: `factory.yml` running stages headless | Orchestration without a person driving | Blueprint only |
| 9 | Run Compose; move infra to `infra/`; self-hosted runner ADR; `deploy.yml` | Stage 9 | Blueprint only |
| 10 | PM layer: PM-tool adapter, meeting → tickets, capacity engine, picker, DSR jobs ([plan](factory/project-management.md)) | Sprints and tickets run through the factory | On demand built: picker, ticket update, blockers, resource requests, DSRs, leave, meeting → tickets ([what is built](factory/project-management.md#what-is-built)); scheduled jobs and capacity pending |
| 11 | Controls: `sense` sensors, `gate.mjs` session hooks with `approve`, audit events, append-only check ([controls](factory/controls.md)) | In-session gates and a full record per change | Built ([what differs](factory/controls.md#what-is-built)); reviewer read-scope hook not built; hooks off until AI-8 is answered |
| 12 | Skills: layered folders, generated domain skills, the 13 recipes, quality and ops skills, `meta-mine-skills` and evals ([skills](factory/skills.md)) | Agents know the codebase, not only the process | Blueprint only |
| 13 | Journey: `proc-triage-change`, tiered and role-owned change folders in `new:change`, role write scope, updated process skills ([journey](factory/journey.md)) | Gates sized to the change | Built: `new:change --lane`, `factory:triage`, `advance`, `status`, `tasks`, `close` |
