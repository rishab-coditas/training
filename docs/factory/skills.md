# Skill-driven development

Agents work through skills. A skill is a folder (`SKILL.md` plus optional reference files and scripts) that an agent loads only when its description matches the task. This chapter says how the codebase and its features are split into skills, and how skills are found, tested and retired.

**Today:** 5 process skills (`start-change`, `implement-task`, `fix-bug`, `close-change`, `new-module`) and 8 roles. None knows the codebase: an agent adding a setting has to rediscover the 7 files it touches.

## Layers

| Layer | Prefix | Knows | Source | Scope |
|---|---|---|---|---|
| Process | `proc-` | The factory flow: lanes, stages, documents | `.factory/skills/process/` | Kit (every project) |
| PM | `pm-` | Tickets, sprints, capacity, DSRs | `.factory/skills/pm/` | Kit |
| Role | `role-` | One persona's job | `.factory/roles/` | Kit |
| Domain | `domain-` | One vertical slice of *this* product: modules, journey, invariants | **Generated** from `module.json`, spec purposes, ARCHITECTURE flows | Project |
| Recipe | `recipe-` | One repeated multi-file change in *this* codebase, as a checklist with scripts | `.factory/skills/recipe/` | Project |
| Quality | `qa-` | Writing and fixing each kind of test and review | `.factory/skills/quality/` | Kit, with project references |
| Ops | `ops-` | Deploy, migrate, recover, rotate | `.factory/skills/ops/` | Kit, with project references |
| Stack | `stack-` | A framework's conventions (Express + zod, Prisma, Next.js, …) | Kit library, chosen at setup (ENG-3) | Kit |
| Meta | `meta-` | The factory itself: setup, mining and testing skills | `.factory/skills/meta/` | Kit |

Process skills are entry points. They load the domain skill for the module in hand and the recipe for the kind of change: `proc-implement-task` → `domain-card-allocation` → `recipe-add-endpoint`.

## Split criteria

Three signals decide whether something becomes a skill, a sub-skill (a reference file inside a parent skill, loaded on demand) or nothing.

| Signal | Measured from | Rule |
|---|---|---|
| **Interdependency** | Co-change in git history and audit `artifact.written` events; import edges in `module.json`; user journeys that cross modules | Modules that change together (co-change ≥ 30% of their commits) or share a journey form **one vertical domain skill**, server and client together. Loosely coupled modules get separate ones |
| **Frequency** | How often a kind of change happens: audit events, PM-tool labels, commit patterns | ≥ 2 per sprint → **top-level skill** with scripts. Occasional → **sub-skill** file inside its parent. Under 1 per quarter and simple → **no skill**; the docs are enough |
| **Redundancy** | Touch count: files that must change together for one logical change. Overlap: repeated text across skills | Touch count ≥ 3 → **recipe** with a checklist, even if rare, and a sensor or test that the touch points agree. Two skills overlapping > 30% → merge, or extract the shared part into one reference |

Two overrides: anything **high-risk** (secrets, security, data deletion) gets its own skill with a human gate whatever its frequency. Any `SKILL.md` over 500 lines splits into sub-skills.

A high touch count is also a design smell. Each recipe notes whether a **refactor change** could reduce the touch points to one source. The recipe is a stopgap; a single source is the fix.

### Evidence in this codebase

| Change | Files that must agree today | Bug from a half-done change (Known gaps) |
|---|---|---|
| New notification type | `notifications.types.ts`, the emitting service, `reception/hooks/useReceptionLive.ts`, `reception/components/AlertsPanel.tsx` | Reception alert text doesn't match the payloads |
| New audit action | `audit.types.ts`, the emitting service, `admin/components/AuditLogViewer.tsx` | Admin audit filter list is incomplete |
| New error code | `<module>.types.ts`, ARCHITECTURE error table, client message (`ReceptionConsole.tsx` for cards) | `CARD_NOT_AVAILABLE` text wrong at reception |
| New setting | `settings.defaults.ts`, `settings.schema.ts`, `settings.service.ts`, `allocation.types.ts`/`engine.ts` when used there, `admin/types.ts`, `admin/components/SettingsForm.tsx`, `OPEN-ASSUMPTIONS.md` | — |
| Response field the client reads | Server service, client component (no shared response type) | Walk-in toast reads `fullName`, payload sends `name` |

Every recipe below with a "touch" reason comes from this pattern.

## Catalogue

✓ = exists today. Everything else is blueprint.

### Process

| Skill | Covers | Why |
|---|---|---|
| `proc-start-change` ✓ | Lane choice, change folder, proposal to design approval | Entry point |
| `proc-triage-change` | Complexity score, tier, rescore after design | Frequency: every ticket |
| `proc-write-proposal` | Proposal with BR/PR and acceptance criteria | Frequency: every feature |
| `proc-write-design` | Design, deltas, contract, ADR need | Frequency |
| `proc-plan-tasks` | `dev/tasks.md` with dependencies, `qa/test.md` | Frequency |
| `proc-implement-task` ✓ | One task, test first, all gates | Frequency: highest |
| `proc-fix-bug` ✓ | Bug lane | Frequency |
| `proc-refactor` | Refactor lane: no behaviour change | Lane |
| `proc-security-patch` | Private fix, expedited release | Risk |
| `proc-run-poc` | Timeboxed spike, findings | Lane |
| `proc-close-change` ✓ | Merge deltas, archive | Frequency |
| `proc-new-module` ✓ | Module anatomy | Touch: manifest, spec, tests, container, ARCHITECTURE, README |
| `proc-release-change` | `release.md` to production | Frequency |

### PM

| Skill | Covers |
|---|---|
| `pm-meeting-to-tickets` | Transcript → evidence-backed drafts → approved tickets (built) |
| `pm-groom-backlog` | Definition of Ready, splits, estimate suggestions |
| `pm-estimate-ticket` | Estimate from similar done tickets (sub-skill of grooming until history exists) |
| `pm-plan-sprint` | Capacity per persona, proposed scope |
| `proc-pick-task` | Next task or ticket for a person or agent (built) |
| `pm-update-ticket`, `pm-raise-blocker`, `pm-resource-request`, `pm-leave` | Ticket sync, blockers, resource requests, leave and out-of-office (built) |
| `pm-assign-ticket` | Assignment suggestion for the PM |
| `pm-collect-dsr`, `pm-send-dsr` | Daily status drafts, confirmation, sending (built, on demand) |
| `pm-sprint-review`, `pm-retro-actions` | Review report; retro actions as tickets |

### Domain (this product)

Vertical slices, chosen by interdependency: imports in `module.json`, the candidate flow in ARCHITECTURE, and the change pairs in Known gaps.

| Skill | Modules (server + client) | Why one slice |
|---|---|---|
| `domain-card-allocation` | allocation, cards, visitors, reception | `visitors` imports the allocation engine and card types; issue/return spans all three (VI7); reception is their only screen |
| `domain-candidate-pipeline` | ta-import, interviews, verification, kiosk, ta-portal | The candidate journey steps 1–3 and 5; walk-ins cross interviews and ta-portal |
| `domain-access` | auth, shell (login, guard), admin users | Roles and sessions change together |
| `domain-operations-data` | audit, notifications, settings, jobs, admin (settings, audit, cards) | Used by every slice; their changes are the high-touch recipes |

Each generated domain skill holds: the modules and their public files, the journey, invariants from each `module.json` `rules`, where tests live, which recipes apply, and links to specs and Known gaps. It **never restates requirements**; it links to them, so it can't drift.

### Recipes (this codebase)

| Skill | Touches | Why |
|---|---|---|
| `recipe-add-endpoint` | Router, `shared/src/api.ts` schema, `requireRole`, error mapping, route test, API map in README | Frequency (11 routers) + touch |
| `recipe-add-response-shape` | `shared/src/api.ts`, service, client consumer | Touch; bug evidence |
| `recipe-add-error-code` | Module types, error handler mapping, ARCHITECTURE table, client message | Touch; bug evidence |
| `recipe-add-setting` | 7 files + OPEN-ASSUMPTIONS | Touch |
| `recipe-add-notification-type` | Types, emitter, PII guard test, reception hook and panel | Touch; bug evidence |
| `recipe-add-audit-action` | Types, emitter, redaction, admin viewer list | Touch; bug evidence |
| `recipe-add-migration` | Prisma schema, migration (raw SQL for partial indexes), DB test | Risk + touch |
| `recipe-add-job` | pg-boss job, schedule, jobs status, test | Touch |
| `recipe-add-role-permission` | Role enum, `requireRole` sites, shell route guard, tests | Risk |
| `recipe-add-sse-event` | Broadcaster, client `useEventStream` consumer | Touch |
| `recipe-add-screen` | Component, states (empty/loading/error/denied), api-client calls, route guard, test | Frequency |
| `recipe-add-ta-sheet-column` | Import parser, template `.xlsx`, validation, docs | Touch |
| `recipe-tune-allocation-parameter` | Setting, engine use, coverage and speed tests, OPEN-ASSUMPTIONS | Risk: core engine |

### Quality

| Skill | Covers |
|---|---|
| `qa-write-unit-test` | Fakes, injected clock, test title with `R<n>` |
| `qa-write-route-test` | supertest against `createApp`: roles, validation, error body |
| `qa-write-db-test` | `*_test` database, harness reset, race tests |
| `qa-write-e2e-journey` | Playwright journey tagged `@PR-n`, page objects, API seeding |
| `qa-close-untested` | Turn an `_Untested_` note into a test |
| `qa-review-diff` | Reviewer checklist (used by `role-reviewer`) |
| `qa-security-review` | Security checklist (used by `role-security`) |
| `qa-accessibility-check` | axe in e2e, keyboard paths on kiosk |
| `qa-spec-drift` | Compare spec, Known gaps and code; report drift |

### Ops

| Skill | Covers |
|---|---|
| `ops-deploy-compose` | Build, tag, deploy on the VM |
| `ops-migrate-production` | Expand/contract migrations, dry run |
| `ops-rollback` | Previous tag, data checks |
| `ops-backup-restore` | Dump, restore rehearsal |
| `ops-incident-triage` | Symptom → runbook → incident file |
| `ops-rotate-secret` | `AUTH_SECRET`, `INVITE_SECRET` (invalidates sent invites) |
| `ops-add-ci-step` | New gate in every CI dialect from setup |

### Knowledge

| Skill | Covers |
|---|---|
| `doc-write-adr` | ADR from the template, status, links |
| `doc-update-architecture` | Module tables, error contract, flows |
| `doc-draft-prd-from-specs` | First `PRD.md` from module specs (L2) |

### Stack (kit library)

`stack-express-zod`, `stack-prisma-postgres`, `stack-pg-boss`, `stack-nextjs-app-router`, `stack-react-testing-library`, `stack-vitest`, `stack-playwright`, `stack-docker-compose`. Installed by setup from the answers to ENG-3 and ENG-7; shared by every project on the same stack.

### Meta

| Skill | Covers |
|---|---|
| `meta-factory-setup` | The setup interview → `factory.config.json` |
| `meta-mine-skills` | Find skill candidates (below) |
| `meta-write-skill` | New skill from a candidate, with evals |
| `meta-eval-skill` | Run a skill's evals headless, report pass rate |
| `meta-retire-skill` | Merge or remove an unused or overlapping skill |

## Anatomy

```
.factory/skills/<layer>/<name>/
├─ SKILL.md            name, description (the trigger), when to use, steps, checks. < 500 lines
├─ <topic>.md          sub-skills and references, loaded only when SKILL.md points to them
├─ scripts/            deterministic helpers (scaffold, verify touch points)
└─ evals/              cases: a task, the files expected to change, the gates expected to pass
```

| Rule | Why |
|---|---|
| Descriptions are distinct and say *when*, not *what* | The description is what triggers a skill; overlapping descriptions load the wrong one |
| Point to real files; never copy code into a skill | Copies drift |
| Domain skills are generated; recipes and process skills are hand-written | Generated where a source exists |
| The generator flattens layers into `<prefix>-<name>` for each tool | Tools read flat skill folders |
| Each layer can be switched off at setup | Small teams don't need 80 skills loaded |

## Lifecycle

| Step | How | Output |
|---|---|---|
| Mine | `meta-mine-skills` reads git history (co-change, touch sets), audit events and PM-tool labels; scores each candidate on the three signals | Candidate list with evidence |
| Propose | A small-tier change adding the skill source | Reviewed like code |
| Eval | `evals/` cases run headless before merge | Pass rate ≥ 80% to merge |
| Measure | Audit events per run: was the skill loaded when it should have been (trigger accuracy)? Did gates pass first time? | Per-skill metrics |
| Retire | Not used in 2 sprints, or overlapping another → merge or remove | Smaller catalogue |

This repository's history (39 commits, mostly large build commits) is too short for co-change mining, so the domain slices above come from imports, journeys and Known gaps. Mining becomes useful after a few sprints of one-task commits.

## Setup

Layers, stack skills, thresholds and the eval pass rate are setup questions SKILL-1 to SKILL-4 in [setup questions](setup-questions.md#skill-skills).
