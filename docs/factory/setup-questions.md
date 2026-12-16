<!-- Generated from .factory/ by `npm run factory:gen`. Do not edit. Source: .factory/setup/questions.json -->

# Setup questions

78 questions, asked in seven sessions by `npm run factory:init` (or answered with `npm run factory:config -- set <ID> <value>`). The journey around them is in [setup journey](setup-journey.md).

## Session 1: Sponsor

### ORG: organisation and product

| ID | Question | Answer | Default | Detected from (brownfield) | Drives |
|---|---|---|---|---|---|
| ORG-1 | Product name and its purpose in one sentence? | text | — (required) | README heading, `package.json` description | README, BRD header, project rule |
| ORG-2 | Delivery model? | product · client project (fixed bid) · client project (T&M) · internal | product | — | Report audiences, client-report gate |
| ORG-3 | Who outside the team receives status reports? | roles and emails (stored outside git) | none | — | DSR audiences |
| ORG-4 | Which regulated data does the product hold? | none · personal · health · payment · other (several) | personal | Schema fields (names, emails, phones) | NFR seeds, security docs, required scans |
| ORG-5 | Where must it run? | cloud · on-prem · hybrid; data residency region | cloud | Compose, IaC, deploy docs | Hosting ADR, infra layout, CI runner placement |
| ORG-6 | New product or existing codebase? | greenfield · brownfield | — (required) | Code present in the repository | Brownfield adds the scan and baseline phases |
| ORG-7 | Where do existing requirements live, if anywhere? | repository docs · wiki · tickets · people's heads (several) | — | `docs/`, wiki links in README | Sources for drafting the first specs and PRD |

## Session 2: PM / scrum master

### TEAM: people and roles

| ID | Question | Answer | Default | Detected from (brownfield) | Drives |
|---|---|---|---|---|---|
| TEAM-1 | Which personas does the team have? | PM · scrum master · BA · UX · architect · dev · QA · DevOps · security (several) | all | — | Roles enabled, `docs/` folders, skills |
| TEAM-2 | Who owns each human gate: PRD, design, merge, production? | JSON: {"prd": "@group", "design": "@group", "merge": "@group", "production": "@group"} | — (required) | `CODEOWNERS` | `CODEOWNERS` (generated), environment reviewers |
| TEAM-3 | Where is the roster kept? | PM tool people · HR system · private file outside git | PM tool | — | Roster adapter |
| TEAM-4 | Working days, hours per day, time zones, holiday calendar? | per team or person | Mon–Fri, 8 h, one zone | — | Capacity engine |
| TEAM-5 | Where does leave come from? | HR system · calendar · manual | manual | — | Leave adapter |
| TEAM-6 | Which personas may agents act as? | developer · QA · UX · DevOps · scrum master · reviewer (several) | developer, QA, reviewer | — | `agent-ok` policy, picker |

### PROC: process

| ID | Question | Answer | Default | Detected from (brownfield) | Drives |
|---|---|---|---|---|---|
| PROC-1 | Method? | Scrum · Kanban · Scrumban | Scrum | PM tool (after INT-1) | Sprints or continuous flow |
| PROC-2 | Sprint length and start day? | weeks, weekday | 2 weeks, Monday | PM tool sprints, if native | Sprint calendar, capacity window |
| PROC-3 | Which ceremonies, and when? | planning · stand-up · grooming · review · retro, with times | all | — | Transcript triggers, DSR schedule |
| PROC-4 | Estimation unit? | story points · hours · T-shirt · none | story points | PM tool estimate field | Ticket fields, capacity maths |
| PROC-5 | Additions to Definition of Ready and Done? | list | the factory's | — | Grooming checks, close gate |
| PROC-6 | Ticket types and workflow status names? | list, mapped to [change states](architecture.md#change-state) | Backlog, Ready, In progress, In review, QA, Done, Blocked | PM tool workflow | Stage map |
| PROC-7 | Which lanes? | feature · bug · ops · refactor · security patch · PoC (several) | all | — | `changes/` layout, `lane` sensor |
| PROC-8 | WIP limit per person and per agent? | numbers | 2 / 1 | — | Picker |
| PROC-9 | DSR: collect time, send time, reply window, audience per role? | times, roles | 09:30, 10:30, 60 min; dev and QA → lead, lead → manager | — | Scheduler, DSR templates |
| PROC-10 | Complexity score: signal weights and tier thresholds? | points per signal; score bands | as in [journey](journey.md#complexity-score): 0–2 small, 3–5 medium, 6+ large | — | `proc-triage-change` |
| PROC-11 | Files and human gates per tier? | per tier | as in [journey](journey.md#files-and-gates-per-tier) | — | `.factory/layout.json` tiers |

## Session 3: PM and DevOps

### INT: integrations

| ID | Question | Answer | Default | Detected from (brownfield) | Drives |
|---|---|---|---|---|---|
| INT-1 | PM tool? | ProofHub · Jira · Linear · Azure Boards · ClickUp · Asana · GitHub Projects · other | — (required) | — | PM adapter, bootstrap plan |
| INT-1a | PM tool base URL, project or board ID, auth (API key header · OAuth · token) and secret name? | JSON: {"baseUrl": "...", "projectId": "...", "auth": {"header": "X-API-KEY", "secretEnv": "PM_API_KEY"}, "headers": {}, "healthcheck": "<path for one read-only GET>"} | — | — | Adapter endpoint config |
| INT-1b | Does it have native sprints, webhooks, custom fields, time entries? Rate limit? | yes/no each; numbers | checked by the validate step where the API allows | Probed by the validate step | Sprint convention, sync mode |
| INT-2 | Meeting transcripts come from? | Google Meet · Teams · Zoom · notes connector · upload · none | upload | — | Transcript adapter |
| INT-3 | Email for DSRs? | Gmail API · Microsoft Graph · SMTP/IMAP; service mailbox | — | — | Mail adapter |
| INT-4 | Chat for approvals and blockers? | Slack · Teams · Google Chat · none | none | — | Notification adapter |
| INT-5 | Calendar? | Google · Outlook · none | none | — | Ceremony times, leave |
| INT-6 | HR or leave system? | Zoho People · BambooHR · other · none | none | — | Leave adapter |
| INT-7 | Design tool? | Figma · other · none | none | Figma links in docs | UX links |
| INT-8 | Where do BRD, PRD and ADRs live? | repository · Confluence · Notion · Google Docs (mirrored from the repo) | repository | `docs/` present | Docs location, mirror job |
| INT-9 | Time tracking? | PM tool · separate tool · none | PM tool | — | Actuals for capacity |

## Session 4: Tech lead / architect

### ENG: engineering

| ID | Question | Answer | Default | Detected from (brownfield) | Drives |
|---|---|---|---|---|---|
| ENG-1 | Repository host? | GitHub · GitLab · Bitbucket · Azure Repos | — (required) | git remote URL | CI dialect, branch protection, CODEOWNERS format |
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

### SKILL: skills

| ID | Question | Answer | Default | Detected from (brownfield) | Drives |
|---|---|---|---|---|---|
| SKILL-1 | Which skill layers to enable? | process · PM · role · domain · recipe · quality · ops · stack · knowledge · meta (several) | all | — | Generated skills ([skills](skills.md)) |
| SKILL-2 | Which stack skills to install? | from the kit library | from ENG-3, ENG-7 | From ENG-3 | `stack-*` skills |
| SKILL-3 | Split thresholds: co-change, changes per sprint, touch count, overlap? | numbers | 30%, 2, 3, 30% | — | `meta-mine-skills` |
| SKILL-4 | Eval pass rate a skill needs to merge? | % | 80% | — | `meta-eval-skill` gate |

### GIT: git strategy

| ID | Question | Answer | Default | Detected from (brownfield) | Drives |
|---|---|---|---|---|---|
| GIT-1 | Branching model? | trunk: commit straight to the trunk · short-lived branches with pull requests · a branch per change with pull requests · GitFlow: develop and release branches | short-lived branches with pull requests | merge commits and `(#n)` suffixes on the trunk; a `develop` branch | Git rule, protected branches in the session hook, what the `merge` gate needs as evidence |
| GIT-2 | Trunk branch name? | branch name | main | `origin/HEAD` | Protected branches, base of `factory:commit-check` and `factory:audit-check` |
| GIT-3 | Branch name pattern? | placeholders `<type>`, `<nnn>`, `<slug>`, `<k>`; must contain `F-<nnn>` | <type>/F-<nnn>-<slug> | — | `factory:commit-check` branch check; the session hook finds the active change from `F-<nnn>` in the branch name |
| GIT-4 | Commit subject convention? | imperative · Conventional Commits | imperative | share of the last 50 subjects in each form; a commitlint config | Git rule, `factory:commit-check` |
| GIT-5 | Longest commit subject allowed? | characters | 50 | longest of the last 50 subjects | Git rule, `factory:commit-check` |
| GIT-6 | How do commits reference the work? | none · Refs: F-<nnn> trailer · PM ticket key in the subject | none | share of the last 50 commits with each form | Git rule, `factory:commit-check` |
| GIT-7 | How are pull requests merged? | squash · merge commit · rebase | squash | `Merge pull request` commits or `(#n)` suffixes on the trunk | Git rule; with squash, `factory:commit-check` checks the pull request title instead of each commit |
| GIT-8 | When does an agent commit? | after each passing step · once per task, when every check passes · once per task, after the reviewer role passes the diff | once per task, when every check passes | — | Git rule (implement-task follows it) |
| GIT-9 | When does an agent push? | never: a person pushes · after each commit · when the task is done | never: a person pushes | — | Git rule; "never" makes the session hook block every agent push |
| GIT-10 | When does work reach the trunk? | each task as it passes, unfinished behaviour behind a flag · the whole change once every task is done | each task as it passes, unfinished behaviour behind a flag | — | Git rule; when a task in `dev/tasks.md` is ticked |

## Session 5: DevOps

### DEL: delivery

| ID | Question | Answer | Default | Detected from (brownfield) | Drives |
|---|---|---|---|---|---|
| DEL-1 | CI provider? | GitHub Actions · GitLab CI · Azure Pipelines · Jenkins | matches ENG-1 | `.github/workflows`, `.gitlab-ci.yml`, `azure-pipelines.yml` | Workflow files |
| DEL-2 | Environments and where each runs? | dev · preview · staging · production (several) | dev, preview, production | Env files, Compose overrides | Environments doc, pipelines |
| DEL-3 | Deploy target and runner location? | Compose on VM · Kubernetes · serverless · PaaS; hosted or self-hosted runner | from ORG-5 | Dockerfile, Compose, Kubernetes manifests | `deploy` pipeline, infra layout, runner ADR |
| DEL-4 | Infrastructure as code? | Terraform · Helm · Compose · none | Compose | `terraform/`, `helm/`, Compose | `infra/` skeleton |
| DEL-5 | Release cadence and approver? | per sprint · continuous; person | per sprint; TEAM-2 owner | — | Release gate |
| DEL-6 | Logs, metrics, alerts, incident channel? | tools | — | Logging and metrics libraries | Ops docs, feedback stage |
| DEL-7 | Secrets manager? | CI secrets · Vault · cloud KMS | CI secrets | Secret references in CI files | Secret references |

## Session 6: Security

### SEC: security and compliance

| ID | Question | Answer | Default | Detected from (brownfield) | Drives |
|---|---|---|---|---|---|
| SEC-1 | Required scans? | SAST · dependencies · secrets · containers (several) | all | Scan steps in existing CI | CI steps |
| SEC-2 | Retention for transcripts, emails and drafts the PM agents process? | days | 30 | — | PM service store |
| SEC-3 | Who approves new agent or integration credentials? | person | TEAM-2 production owner | — | Credential runbook |

## Session 7: Tech lead with the sponsor

### AI: agents and autonomy

| ID | Question | Answer | Default | Detected from (brownfield) | Drives |
|---|---|---|---|---|---|
| AI-1 | Which AI coding tools does the team use? | Claude Code · Codex · Cursor · other (several) | — (required) | `CLAUDE.md`, `AGENTS.md`, `.cursor/` | Generator targets |
| AI-2 | Which models, and what may be sent to them (code, transcripts, emails)? | per data type | code yes; transcripts and email after approval | — | Allowed integrations, redaction |
| AI-3 | Autonomy level per stage? | L0–L5 per stage | the [feasibility](feasibility.md#per-stage) targets | — | Gates, approvals |
| AI-4 | Where may agents create branches and push? | A: only inside CI · B: `agent/*` branches from anywhere | — (required) | — | Runner permissions, rules |
| AI-5 | Budget per run and per change; attempts before escalation? | spend, turns, count | 3 attempts | — | Runner limits |
| AI-6 | Where does the headless runner run? | CI · a server · developer machines only | CI | — | `factory` pipeline |
| AI-7 | How many independent tasks may run in parallel? | number | 3 | — | Runner worktree pool |
| AI-8 | Which session hooks to install, in tools that support them? | approval gates · sensors · role write scope (several) | all | — | `.claude/settings.json` hooks (generated) |
