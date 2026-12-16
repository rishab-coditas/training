# Factory setup journey

How a team installs the factory in a repository, from the decision to adopt it to its first change running through it. The questions are below; what the answers produce and the config format are in [setup reference](setup.md).

## Who takes part

| Role | Part in setup |
|---|---|
| Factory owner (usually the tech lead) | Runs setup, owns `.factory/`, approves generated output |
| Sponsor / delivery manager | Organisation answers; signs off go-live |
| PM / scrum master | Team, process and PM-tool answers; approves the PM-tool bootstrap |
| Tech lead / architect | Engineering, skills and autonomy answers |
| DevOps | Delivery answers; creates credentials and runners |
| Security | Security answers; approves agent and integration credentials |
| One developer | Runs the pilot change |

## Greenfield and brownfield

| | Greenfield (new product) | Brownfield (existing code) |
|---|---|---|
| Scan | — | The repository is scanned and most engineering and delivery answers are prefilled |
| Specs | Written from the first change | Drafted from code and existing docs (L2), reviewed by the tech lead |
| Module manifests | Created with each module | Generated from the import graph |
| Gates | Strict from day one | Ratchet: today's gaps are the baseline, numbers may only improve |
| First change | A small feature | A real Known gap (here: VI7) |

## Phases

| # | Phase | Who | Output | Approval |
|---|---|---|---|---|
| 0 | **Prepare**: accounts and credentials ([checklist](#prerequisites)) | DevOps, PM | Bot users, API keys in the secret store, runner access | Security approves credentials |
| 1 | **Install the kit**: copy `.factory/`, generator, checks | Factory owner | Kit in a branch | — |
| 2 | **Scan** (brownfield): detect stack, layout, CI, tests, existing agent files, module graph | `meta-factory-setup` | Prefilled answers marked *detected* | — |
| 3 | **Interviews**: seven short sessions, one per answerer ([questions](#questions)) | Each owner with `meta-factory-setup` | Answers; detected ones confirmed or corrected | Each answerer confirms their session |
| 4 | **Review config**: the whole `factory.config.json` in one pull request | Factory owner | Reviewed config | **Tech lead and sponsor** |
| 5 | **Validate**: required answers present, named secrets set, one read-only call per integration, capabilities probed | `meta-factory-setup` | Validation report | — |
| 6 | **Generate**: preview of every file to be written, then write | Generator | Rules, roles, skills, tool files, docs skeleton, CODEOWNERS, CI, gates, schedules | Factory owner approves the preview |
| 7 | **Bootstrap tools**: labels, Factory ID field, stages, sprint convention in the PM tool; branch protection; environments | Generator, DevOps | Tools ready | **PM approves the PM-tool plan**; repo admin applies protection |
| 8 | **Baseline** (brownfield): draft missing specs and manifests, record existing gaps and untested requirements | Agents (L2), tech lead | Baseline committed | Tech lead |
| 9 | **Gates on**: strict, or ratchet from the baseline (ENG-11) | Factory owner | CI enforcing | — |
| 10 | **Pilot**: one change end to end ([journey](journey.md)) | One developer, the PM | A released change, its audit log, metrics | Go / no-go by the sponsor |
| 11 | **Calibrate**: after 2–3 sprints, tune score weights, capacity focus factor, skill thresholds | PM, tech lead | Setup re-run with new answers | — |

Re-running setup changes answers, never hand-written files: the generator compares the new config with the old and regenerates only what it owns.

## Prerequisites

| Item | Owner | Needed for |
|---|---|---|
| Admin rights on the repository host | DevOps | Branch protection, CODEOWNERS, environments |
| Group handles for each gate owner | PM | CODEOWNERS |
| PM-tool bot user and API credential | PM, DevOps | Ticket sync, bootstrap |
| Service mailbox and mail API credential | DevOps | DSRs |
| Transcript source access | PM | Meeting → tickets |
| Model and coding-tool licences; data policy agreed | Sponsor, security | Agents |
| CI runner (self-hosted for on-prem deploys) | DevOps | Pipelines |
| Secret store entries, named as the config will name them | DevOps | Everything above |

## Questions

68 questions in seven sessions. Each session takes one person; detected answers are shown for confirmation instead of being asked. `Default` is used when the answerer has no preference.

| Session | Answered by | Areas | Questions |
|---|---|---|---|
| 1 | Sponsor | ORG | 7 |
| 2 | PM / scrum master | TEAM, PROC | 17 |
| 3 | PM and DevOps | INT | 11 |
| 4 | Tech lead / architect | ENG, SKILL | 15 |
| 5 | DevOps | DEL | 7 |
| 6 | Security | SEC | 3 |
| 7 | Tech lead with the sponsor | AI | 8 |

### Session 1: Sponsor

#### ORG: organisation and product
Answered by: Sponsor.

| ID | Question | Answer | Default | Detected from (brownfield) | Drives |
|---|---|---|---|---|---|
| ORG-1 | Product name and its purpose in one sentence? | text | — | README heading, `package.json` description | README, BRD header, project rule |
| ORG-2 | Delivery model? | product · client project (fixed bid) · client project (T&M) · internal | product | — | Report audiences, client-report gate |
| ORG-3 | Who outside the team receives status reports? | roles and emails (stored outside git) | none | — | DSR audiences |
| ORG-4 | Which regulated data does the product hold? | none · personal · health · payment · other | personal | Schema fields (names, emails, phones) | NFR seeds, security docs, required scans |
| ORG-5 | Where must it run? | cloud · on-prem · hybrid; data residency region | cloud | Compose, IaC, deploy docs | Hosting ADR, infra layout, CI runner placement |
| ORG-6 | New product or existing codebase? | greenfield · brownfield | — | Code present in the repository | Brownfield adds the scan and baseline phases |
| ORG-7 | Where do existing requirements live, if anywhere? | repository docs · wiki · tickets · people's heads | — | `docs/`, wiki links in README | Sources for drafting the first specs and PRD |

### Session 2: PM / scrum master

#### TEAM: people and roles
Answered by: PM / scrum master.

| ID | Question | Answer | Default | Detected from (brownfield) | Drives |
|---|---|---|---|---|---|
| TEAM-1 | Which personas does the team have? | PM · scrum master · BA · UX · architect · dev · QA · DevOps · security | all | — | Roles enabled, `docs/` folders, skills |
| TEAM-2 | Who owns each human gate: PRD, design, merge, production? | person or group per gate | — (required) | `CODEOWNERS` | CODEOWNERS, environment reviewers |
| TEAM-3 | Where is the roster kept? | PM tool people · HR system · private file outside git | PM tool | — | Roster adapter |
| TEAM-4 | Working days, hours per day, time zones, holiday calendar? | per team or person | Mon–Fri, 8 h, one zone | — | Capacity engine |
| TEAM-5 | Where does leave come from? | HR system · calendar · manual | manual | — | Leave adapter |
| TEAM-6 | Which personas may agents act as? | developer · QA · UX · DevOps · scrum master · reviewer | developer, QA, reviewer | — | `agent-ok` policy, picker |

#### PROC: process
Answered by: PM / scrum master.

| ID | Question | Answer | Default | Detected from (brownfield) | Drives |
|---|---|---|---|---|---|
| PROC-1 | Method? | Scrum · Kanban · Scrumban | Scrum | PM tool (after INT-1) | Sprints or continuous flow |
| PROC-2 | Sprint length and start day? | weeks, weekday | 2 weeks, Monday | PM tool sprints, if native | Sprint calendar, capacity window |
| PROC-3 | Which ceremonies, and when? | planning · stand-up · grooming · review · retro, with times | all | — | Transcript triggers, DSR schedule |
| PROC-4 | Estimation unit? | story points · hours · T-shirt · none | story points | PM tool estimate field | Ticket fields, capacity maths |
| PROC-5 | Additions to Definition of Ready and Done? | list | the factory's | — | Grooming checks, close gate |
| PROC-6 | Ticket types and workflow status names? | list, mapped to [change states](architecture.md#change-state) | Backlog, Ready, In progress, In review, QA, Done, Blocked | PM tool workflow | Stage map |
| PROC-7 | Which lanes? | feature · bug · ops · refactor · security patch · PoC | all | — | `changes/` layout, `lane` sensor |
| PROC-8 | WIP limit per person and per agent? | numbers | 2 / 1 | — | Picker |
| PROC-9 | DSR: collect time, send time, reply window, audience per role? | times, roles | 09:30, 10:30, 60 min; dev and QA → lead, lead → manager | — | Scheduler, DSR templates |
| PROC-10 | Complexity score: signal weights and tier thresholds? | points per signal; score bands | as in [journey](journey.md#complexity-score): 0–2 small, 3–5 medium, 6+ large | — | `proc-triage-change` |
| PROC-11 | Files and human gates per tier? | per tier | as in [journey](journey.md#files-and-gates-per-tier) | — | Change layout, `.factory/gates.json` |

### Session 3: PM and DevOps

#### INT: integrations
Answered by: PM (tools) and DevOps (credentials).

| ID | Question | Answer | Default | Detected from (brownfield) | Drives |
|---|---|---|---|---|---|
| INT-1 | PM tool? | ProofHub · Jira · Linear · Azure Boards · ClickUp · Asana · GitHub Projects · other | — (required) | — | PM adapter, bootstrap plan |
| INT-1a | PM tool base URL, project or board ID, auth (API key header · OAuth · token) and secret name? | values | — | — | Adapter endpoint config |
| INT-1b | Does it have native sprints, webhooks, custom fields, time entries? Rate limit? | yes/no each; numbers | checked by the validate step where the API allows | Probed by the validate step | Sprint convention, sync mode |
| INT-2 | Meeting transcripts come from? | Google Meet · Teams · Zoom · notes connector · upload · none | upload | — | Transcript adapter |
| INT-3 | Email for DSRs? | Gmail API · Microsoft Graph · SMTP/IMAP; service mailbox | — | — | Mail adapter |
| INT-4 | Chat for approvals and blockers? | Slack · Teams · Google Chat · none | none | — | Notification adapter |
| INT-5 | Calendar? | Google · Outlook · none | none | — | Ceremony times, leave |
| INT-6 | HR or leave system? | Zoho People · BambooHR · other · none | none | — | Leave adapter |
| INT-7 | Design tool? | Figma · other · none | none | Figma links in docs | UX links |
| INT-8 | Where do BRD, PRD and ADRs live? | repository · Confluence · Notion · Google Docs (mirrored from the repo) | repository | `docs/` present | Docs location, mirror job |
| INT-9 | Time tracking? | PM tool · separate tool · none | PM tool | — | Actuals for capacity |

### Session 4: Tech lead / architect

#### ENG: engineering
Answered by: Tech lead / architect.

| ID | Question | Answer | Default | Detected from (brownfield) | Drives |
|---|---|---|---|---|---|
| ENG-1 | Repository host? | GitHub · GitLab · Bitbucket · Azure Repos | GitHub | git remote URL | CI dialect, branch protection, CODEOWNERS format |
| ENG-2 | Layout? | monorepo with workspaces · one repo per service | monorepo | Workspaces in `package.json`, `pnpm-workspace.yaml`, several services | Module discovery |
| ENG-3 | Stack per tier: front end, API, database, jobs, language versions? | values | — | Dependencies, lockfiles, Dockerfiles | Code rules, module anatomy, stack ADRs |
| ENG-4 | Where do modules live? | glob paths | `*/src/modules/*` | Folder patterns such as `src/modules/*` | `check-trace`, `check-modules` |
| ENG-5 | Package manager and runtime version file? | npm · pnpm · yarn · pip · maven · …; `.nvmrc` etc. | from the repo | Lockfile, `.nvmrc`, `.tool-versions` | CI setup steps |
| ENG-6 | API style and contract location? | REST + zod · OpenAPI · GraphQL · gRPC; path | from the repo | zod schemas, OpenAPI files | Contract rule |
| ENG-7 | Test tools per layer: unit, integration/DB, e2e? | e.g. Vitest · Playwright | Playwright for e2e | Test configs (`vitest.config.*`, `playwright.config.*`) | Test strategy, scaffolds |
| ENG-8 | Coverage gates: which paths, which thresholds? | paths, % | core engine 100% | Coverage thresholds in test config | Test config |
| ENG-9 | Requirement ID scheme? | default or custom prefixes | BR, PR, NFR, R, ADR, F, G | ID patterns already in docs (`R12`, `REQ-3`) | `check-trace`, templates |
| ENG-10 | Traceability: strict (lint fails when a requirement has no test) or advisory (gaps reported for approval)? | strict · advisory | strict | — | `check-trace`, `untested` sensor |
| ENG-11 | Turn gates on strict now, or ratchet from a baseline? | strict · ratchet | greenfield: strict; brownfield: ratchet | — | Gate config: existing gaps accepted, numbers may only improve |

#### SKILL: skills
Answered by: Tech lead.

| ID | Question | Answer | Default | Detected from (brownfield) | Drives |
|---|---|---|---|---|---|
| SKILL-1 | Which skill layers to enable? | process · PM · role · domain · recipe · quality · ops · stack · knowledge · meta | all | — | Generated skills ([skills](skills.md)) |
| SKILL-2 | Which stack skills to install? | from the kit library | from ENG-3, ENG-7 | From ENG-3 | `stack-*` skills |
| SKILL-3 | Split thresholds: co-change, changes per sprint, touch count, overlap? | numbers | 30%, 2, 3, 30% | — | `meta-mine-skills` |
| SKILL-4 | Eval pass rate a skill needs to merge? | % | 80% | — | `meta-eval-skill` gate |

### Session 5: DevOps

#### DEL: delivery
Answered by: DevOps.

| ID | Question | Answer | Default | Detected from (brownfield) | Drives |
|---|---|---|---|---|---|
| DEL-1 | CI provider? | GitHub Actions · GitLab CI · Azure Pipelines · Jenkins | matches ENG-1 | `.github/workflows`, `.gitlab-ci.yml`, `azure-pipelines.yml` | Workflow files |
| DEL-2 | Environments and where each runs? | dev · preview · staging · production | dev, preview, production | Env files, Compose overrides | Environments doc, pipelines |
| DEL-3 | Deploy target and runner location? | Compose on VM · Kubernetes · serverless · PaaS; hosted or self-hosted runner | from ORG-5 | Dockerfile, Compose, Kubernetes manifests | `deploy` pipeline, infra layout, runner ADR |
| DEL-4 | Infrastructure as code? | Terraform · Helm · Compose · none | Compose | `terraform/`, `helm/`, Compose | `infra/` skeleton |
| DEL-5 | Release cadence and approver? | per sprint · continuous; person | per sprint; TEAM-2 owner | — | Release gate |
| DEL-6 | Logs, metrics, alerts, incident channel? | tools | — | Logging and metrics libraries | Ops docs, feedback stage |
| DEL-7 | Secrets manager? | CI secrets · Vault · cloud KMS | CI secrets | Secret references in CI files | Secret references |

### Session 6: Security

#### SEC: security and compliance
Answered by: Security.

| ID | Question | Answer | Default | Detected from (brownfield) | Drives |
|---|---|---|---|---|---|
| SEC-1 | Required scans? | SAST · dependencies · secrets · containers | all | Scan steps in existing CI | CI steps |
| SEC-2 | Retention for transcripts, emails and drafts the PM agents process? | days | 30 | — | PM service store |
| SEC-3 | Who approves new agent or integration credentials? | person | TEAM-2 production owner | — | Credential runbook |

### Session 7: Tech lead with the sponsor

#### AI: agents and autonomy
Answered by: Tech lead with the sponsor.

| ID | Question | Answer | Default | Detected from (brownfield) | Drives |
|---|---|---|---|---|---|
| AI-1 | Which AI coding tools does the team use? | Claude Code · Codex · Cursor · other | all three | `CLAUDE.md`, `AGENTS.md`, `.cursor/` | Generator targets |
| AI-2 | Which models, and what may be sent to them (code, transcripts, emails)? | per data type | code yes; transcripts and email after approval | — | Allowed integrations, redaction |
| AI-3 | Autonomy level per stage? | L0–L5 per stage | the [feasibility](feasibility.md#per-stage) targets | — | Gates, approvals |
| AI-4 | Where may agents create branches and push? | A: only inside CI · B: `agent/*` branches from anywhere | A | — | Runner permissions, rules |
| AI-5 | Budget per run and per change; attempts before escalation? | spend, turns, count | 3 attempts | — | Runner limits |
| AI-6 | Where does the headless runner run? | CI · a server · developer machines only | CI | — | `factory` pipeline |
| AI-7 | How many independent tasks may run in parallel? | number | 3 | — | Runner worktree pool |
| AI-8 | Which session hooks to install (approval gates, sensors on write, reviewer scope)? | per tool that supports hooks | all, where supported | — | Generated hook settings, `.factory/gates.json` |

## Setup is done when

- Every required answer is confirmed and the config is merged.
- Every integration passed its read-only call.
- `npm run lint` passes with the generated files, and CI runs on the host.
- Branch protection, CODEOWNERS and the production environment approvers are in place.
- The PM tool has the agreed labels, Factory ID field and stages.
- The pilot change is released and its metrics are recorded.

## Worked example: this repository

| Area | Detected by the scan | Still to ask |
|---|---|---|
| ORG | Name and purpose (README), on-prem (Compose, ADR-006), personal data (candidate fields) | Delivery model, report audiences |
| TEAM, PROC | — | All: no PM tool or roster in the repository |
| INT | Docs live in the repository | PM tool, transcripts, email, chat, calendar, HR |
| ENG | GitHub; npm workspaces; Node 22 (`.nvmrc`); Express, Prisma, Next.js; module globs; zod contract; Vitest; allocation coverage 100%; `R<n>` IDs | Playwright confirmation; traceability mode; strict or ratchet |
| DEL | GitHub Actions (`ci.yml`), Compose on a VM, pino logs | Environments beyond production, runner location, release approver |
| AI | `CLAUDE.md`, `AGENTS.md`, `.cursor/` present | Models and data policy, autonomy per stage, branch policy, budgets |
| SEC | — | Required scans, retention, credential approver |
