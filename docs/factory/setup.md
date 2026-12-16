# Factory setup

A one-time interview, run when the factory is installed in a repository. The answers go into one file, `.factory/factory.config.json`. The generator reads that file to lay out the folders, rules, roles, CI, integration endpoints and PM conventions. After setup, work follows the structure in [`FACTORY.md`](../FACTORY.md).

## Flow

| # | Step | Output |
|---|---|---|
| 1 | **Interview**: the `factory-setup` skill asks the questions below, area by area, skipping ones that don't apply (`When`) | Answers |
| 2 | **Write config** | `.factory/factory.config.json` (no secrets; secrets are named, never stored) |
| 3 | **Validate**: required answers present; every named secret set in the environment; each integration answers one read-only call | Validation report |
| 4 | **Generate** | The outputs in [what the answers generate](#what-the-answers-generate) |
| 5 | **Bootstrap tools**: show the plan for labels, fields, stages and the sprint convention in the PM tool; apply after approval | PM tool ready |
| 6 | **Commit** | One commit with the config and generated files |

Re-running setup changes answers, not files: the generator compares the new config with the old and regenerates only what it owns. Hand-written documents are never overwritten.

## Questions

`Default` is used when the person has no preference. `Drives` names what the answer changes.

### ORG: organisation and product

| ID | Question | Answer | Default | Drives |
|---|---|---|---|---|
| ORG-1 | Product name and its purpose in one sentence? | text | — | README, BRD header, project rule |
| ORG-2 | Delivery model? | product · client project (fixed bid) · client project (T&M) · internal | product | Report audiences, client-report gate |
| ORG-3 | Who outside the team receives status reports? | roles and emails (stored outside git) | none | DSR audiences |
| ORG-4 | Which regulated data does the product hold? | none · personal · health · payment · other | personal | NFR seeds, security docs, required scans |
| ORG-5 | Where must it run? | cloud · on-prem · hybrid; data residency region | cloud | Hosting ADR, infra layout, CI runner placement |

### TEAM: people and roles

| ID | Question | Answer | Default | Drives |
|---|---|---|---|---|
| TEAM-1 | Which personas does the team have? | PM · scrum master · BA · UX · architect · dev · QA · DevOps · security | all | Roles enabled, `docs/` folders, skills |
| TEAM-2 | Who owns each human gate: PRD, design, merge, production? | person or group per gate | — (required) | CODEOWNERS, environment reviewers |
| TEAM-3 | Where is the roster kept? | PM tool people · HR system · private file outside git | PM tool | Roster adapter |
| TEAM-4 | Working days, hours per day, time zones, holiday calendar? | per team or person | Mon–Fri, 8 h, one zone | Capacity engine |
| TEAM-5 | Where does leave come from? | HR system · calendar · manual | manual | Leave adapter |
| TEAM-6 | Which personas may agents act as? | developer · QA · UX · DevOps · scrum master · reviewer | developer, QA, reviewer | `agent-ok` policy, picker |

### PROC: process

| ID | Question | Answer | Default | Drives |
|---|---|---|---|---|
| PROC-1 | Method? | Scrum · Kanban · Scrumban | Scrum | Sprints or continuous flow |
| PROC-2 | Sprint length and start day? | weeks, weekday | 2 weeks, Monday | Sprint calendar, capacity window |
| PROC-3 | Which ceremonies, and when? | planning · stand-up · grooming · review · retro, with times | all | Transcript triggers, DSR schedule |
| PROC-4 | Estimation unit? | story points · hours · T-shirt · none | story points | Ticket fields, capacity maths |
| PROC-5 | Additions to Definition of Ready and Done? | list | the factory's | Grooming checks, close gate |
| PROC-6 | Ticket types and workflow status names? | list, mapped to [change states](architecture.md#change-state) | Backlog, Ready, In progress, In review, QA, Done, Blocked | Stage map |
| PROC-7 | Which lanes? | feature · bug · ops · refactor · security patch · PoC | all | `changes/` layout, `lane` sensor |
| PROC-8 | WIP limit per person and per agent? | numbers | 2 / 1 | Picker |
| PROC-9 | DSR: collect time, send time, reply window, audience per role? | times, roles | 09:30, 10:30, 60 min; dev and QA → lead, lead → manager | Scheduler, DSR templates |
| PROC-10 | Complexity score: signal weights and tier thresholds? | points per signal; score bands | as in [journey](journey.md#complexity-score): 0–2 small, 3–5 medium, 6+ large | `proc-triage-change` |
| PROC-11 | Files and human gates per tier? | per tier | as in [journey](journey.md#files-and-gates-per-tier) | Change layout, `.factory/gates.json` |

### INT: integrations

Each integration records: tool, base URL, auth method, the **name** of the environment variable holding the secret, the IDs it needs, capabilities and rate limit.

| ID | Question | Answer | Default | Drives |
|---|---|---|---|---|
| INT-1 | PM tool? | ProofHub · Jira · Linear · Azure Boards · ClickUp · Asana · GitHub Projects · other | — (required) | PM adapter, bootstrap plan |
| INT-1a | PM tool base URL, project or board ID, auth (API key header · OAuth · token) and secret name? | values | — | Adapter endpoint config |
| INT-1b | Does it have native sprints, webhooks, custom fields, time entries? Rate limit? | yes/no each; numbers | checked by the validate step where the API allows | Sprint convention, sync mode |
| INT-2 | Meeting transcripts come from? | Google Meet · Teams · Zoom · notes connector · upload · none | upload | Transcript adapter |
| INT-3 | Email for DSRs? | Gmail API · Microsoft Graph · SMTP/IMAP; service mailbox | — | Mail adapter |
| INT-4 | Chat for approvals and blockers? | Slack · Teams · Google Chat · none | none | Notification adapter |
| INT-5 | Calendar? | Google · Outlook · none | none | Ceremony times, leave |
| INT-6 | HR or leave system? | Zoho People · BambooHR · other · none | none | Leave adapter |
| INT-7 | Design tool? | Figma · other · none | none | UX links |
| INT-8 | Where do BRD, PRD and ADRs live? | repository · Confluence · Notion · Google Docs (mirrored from the repo) | repository | Docs location, mirror job |
| INT-9 | Time tracking? | PM tool · separate tool · none | PM tool | Actuals for capacity |

### ENG: engineering

| ID | Question | Answer | Default | Drives |
|---|---|---|---|---|
| ENG-1 | Repository host? | GitHub · GitLab · Bitbucket · Azure Repos | GitHub | CI dialect, branch protection, CODEOWNERS format |
| ENG-2 | Layout? | monorepo with workspaces · one repo per service | monorepo | Module discovery |
| ENG-3 | Stack per tier: front end, API, database, jobs, language versions? | values | — | Code rules, module anatomy, stack ADRs |
| ENG-4 | Where do modules live? | glob paths | `*/src/modules/*` | `check-trace`, `check-modules` |
| ENG-5 | Package manager and runtime version file? | npm · pnpm · yarn · pip · maven · …; `.nvmrc` etc. | from the repo | CI setup steps |
| ENG-6 | API style and contract location? | REST + zod · OpenAPI · GraphQL · gRPC; path | from the repo | Contract rule |
| ENG-7 | Test tools per layer: unit, integration/DB, e2e? | e.g. Vitest · Playwright | Playwright for e2e | Test strategy, scaffolds |
| ENG-8 | Coverage gates: which paths, which thresholds? | paths, % | core engine 100% | Test config |
| ENG-9 | Requirement ID scheme? | default or custom prefixes | BR, PR, NFR, R, ADR, F, G | `check-trace`, templates |
| ENG-10 | Traceability: strict (lint fails when a requirement has no test) or advisory (gaps reported for approval)? | strict · advisory | strict | `check-trace`, `untested` sensor |

### DEL: delivery

| ID | Question | Answer | Default | Drives |
|---|---|---|---|---|
| DEL-1 | CI provider? | GitHub Actions · GitLab CI · Azure Pipelines · Jenkins | matches ENG-1 | Workflow files |
| DEL-2 | Environments and where each runs? | dev · preview · staging · production | dev, preview, production | Environments doc, pipelines |
| DEL-3 | Deploy target and runner location? | Compose on VM · Kubernetes · serverless · PaaS; hosted or self-hosted runner | from ORG-5 | `deploy` pipeline, infra layout, runner ADR |
| DEL-4 | Infrastructure as code? | Terraform · Helm · Compose · none | Compose | `infra/` skeleton |
| DEL-5 | Release cadence and approver? | per sprint · continuous; person | per sprint; TEAM-2 owner | Release gate |
| DEL-6 | Logs, metrics, alerts, incident channel? | tools | — | Ops docs, feedback stage |
| DEL-7 | Secrets manager? | CI secrets · Vault · cloud KMS | CI secrets | Secret references |

### AI: agents and autonomy

| ID | Question | Answer | Default | Drives |
|---|---|---|---|---|
| AI-1 | Which AI coding tools does the team use? | Claude Code · Codex · Cursor · other | all three | Generator targets |
| AI-2 | Which models, and what may be sent to them (code, transcripts, emails)? | per data type | code yes; transcripts and email after approval | Allowed integrations, redaction |
| AI-3 | Autonomy level per stage? | L0–L5 per stage | the [feasibility](feasibility.md#per-stage) targets | Gates, approvals |
| AI-4 | Where may agents create branches and push? | A: only inside CI · B: `agent/*` branches from anywhere | A | Runner permissions, rules |
| AI-5 | Budget per run and per change; attempts before escalation? | spend, turns, count | 3 attempts | Runner limits |
| AI-6 | Where does the headless runner run? | CI · a server · developer machines only | CI | `factory` pipeline |
| AI-7 | How many independent tasks may run in parallel? | number | 3 | Runner worktree pool |
| AI-8 | Which session hooks to install (approval gates, sensors on write, reviewer scope)? | per tool that supports hooks | all, where supported | Generated hook settings, `.factory/gates.json` |

### SKILL: skills

| ID | Question | Answer | Default | Drives |
|---|---|---|---|---|
| SKILL-1 | Which skill layers to enable? | process · PM · role · domain · recipe · quality · ops · stack · knowledge · meta | all | Generated skills ([skills](skills.md)) |
| SKILL-2 | Which stack skills to install? | from the kit library | from ENG-3, ENG-7 | `stack-*` skills |
| SKILL-3 | Split thresholds: co-change, changes per sprint, touch count, overlap? | numbers | 30%, 2, 3, 30% | `meta-mine-skills` |
| SKILL-4 | Eval pass rate a skill needs to merge? | % | 80% | `meta-eval-skill` gate |

### SEC: security and compliance

| ID | Question | Answer | Default | Drives |
|---|---|---|---|---|
| SEC-1 | Required scans? | SAST · dependencies · secrets · containers | all | CI steps |
| SEC-2 | Retention for transcripts, emails and drafts the PM agents process? | days | 30 | PM service store |
| SEC-3 | Who approves new agent or integration credentials? | person | TEAM-2 production owner | Credential runbook |

## What the answers generate

| Output | From |
|---|---|
| `.factory/factory.config.json` | All answers (no secrets) |
| `.env.example` entries, one per named secret | INT-*, DEL-7 |
| `.factory/rules/project.md`, `code.md` filled in | ORG-1, ENG-3, ENG-6 |
| Enabled roles and skills; harness files per tool | TEAM-1, TEAM-6, AI-1 |
| `docs/` folders per persona; NFR and ADR seeds | TEAM-1, ORG-4, ORG-5, ENG-3, DEL-3 |
| `CODEOWNERS`, branch protection and environment reviewers (as a checklist when the host API can't be called) | TEAM-2, ENG-1 |
| CI workflows: checks, e2e, deploy, factory runner | DEL-1, ENG-5, ENG-7, ENG-8, SEC-1, AI-6 |
| Integration endpoint configs (`integrations` section of the config) | INT-* |
| PM bootstrap plan: labels, Factory ID field, stages, sprint convention | INT-1, PROC-1, PROC-4, PROC-6 |
| Scheduler entries: DSR collect and send, sync cadence | PROC-9, INT-1b |
| Capacity settings | TEAM-4, TEAM-5, PROC-2, PROC-4 |
| Module globs for checks; module and spec templates | ENG-4, ENG-9 |
| `e2e/` and `infra/` skeletons | ENG-7, DEL-3, DEL-4 |

## Config example

What this repository's config would hold. `TBD` marks questions not answered yet.

```json
{
  "org": { "name": "Visitor Registry", "delivery": "internal", "regulatedData": ["personal"], "hosting": "on-prem" },
  "team": { "personas": ["pm", "ux", "architect", "dev", "qa", "devops", "security"], "gateOwners": "TBD", "agentPersonas": ["developer", "qa", "reviewer"] },
  "process": { "method": "scrum", "sprintWeeks": 2, "estimate": "points", "wip": { "person": 2, "agent": 1 } },
  "integrations": {
    "pm": {
      "tool": "proofhub",
      "baseUrl": "https://<company>.proofhub.com/api/v3/",
      "auth": { "type": "header", "header": "X-API-KEY", "secretEnv": "PM_API_KEY" },
      "headers": { "User-Agent": "<app name> (<contact>)" },
      "projectId": "TBD",
      "capabilities": { "sprints": false, "webhooks": false, "customFields": true, "timeEntries": true },
      "rateLimit": { "requests": 25, "perSeconds": 10 },
      "stageMap": { "Backlog": "proposed", "Ready": "designed", "In progress": "building", "In review": "in-review", "QA": "verifying", "Done": "closed", "Blocked": "blocked" },
      "fields": { "factoryId": "TBD" }
    },
    "transcripts": { "source": "TBD" },
    "email": { "provider": "TBD", "secretEnv": "MAIL_CREDENTIALS" }
  },
  "engineering": { "host": "github", "layout": "monorepo", "moduleGlobs": ["server/src/modules/*", "client/src/modules/*"], "e2e": "playwright", "coverage": { "server/src/modules/allocation/allocation.engine.ts": 100 } },
  "delivery": { "ci": "github-actions", "environments": ["dev", "preview", "production"], "deploy": "compose-vm", "runner": "self-hosted" },
  "ai": { "tools": ["claude-code", "codex", "cursor"], "branchPolicy": "TBD", "attempts": 3 }
}
```

## How the factory is installed

The factory is a kit, not part of any one product: `.factory/` (rules, roles, skills, templates, setup), the generator and the checks. Installing it into a repository copies the kit, runs setup once, and commits the result. Kit updates arrive as a new kit version; the generator regenerates owned files and leaves the answers alone.
