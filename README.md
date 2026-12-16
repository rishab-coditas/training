# Visitor Registry

An on-prem web app that hands out a limited pool of **30 visitor cards** by priority. It sorts interview candidates (from the TA sheet) from other visitors (couriers, vendors), checks candidates against a signed QR invite, and holds cards for candidates who are due soon.

**Stack:** Next.js (client) · Node.js + Express (server) · PostgreSQL (Prisma) · pg-boss · Vitest

## Where to read
| Read this | For |
|---|---|
| [`docs/FACTORY.md`](docs/FACTORY.md) | Repository map, personas, the flow from idea to production, lanes |
| [`docs/product/`](docs/product/) | Business requirements, non-functional requirements, open assumptions |
| [`docs/architecture/ARCHITECTURE.md`](docs/architecture/ARCHITECTURE.md) | Modules, data model, allocation formula, request flow |
| [`docs/adr/`](docs/adr/) | Why each costly choice was made |
| [`docs/ux/`](docs/ux/), [`docs/qa/`](docs/qa/), [`docs/ops/`](docs/ops/), [`docs/security/`](docs/security/) | Each discipline's documents |
| [`changes/`](changes/) | Features in flight, and how to start one |
| [`docs/VERIFICATION.md`](docs/VERIFICATION.md) | What has been checked, automated and by hand, and when |
| [`TASKS.md`](TASKS.md) | Phase 0 scaffolding and build order |
| `server/src/modules/<m>/` and `client/src/modules/<m>/` | Each module's `spec/requirements.md`, `tests/*.test.ts(x)` and `TASKS.md` |

**IDs.** Requirements are `R<n>`, numbered within their module (`allocation R4`). Business, product and non-functional requirements are `BR-<n>`, `PR-<n>` and `NFR-<n>`; decisions `ADR-<nnn>`; changes `F-<nnn>`. Assumptions are `ASM-<n>`. Tasks carry a module prefix that is unique across the repo (`AL` allocation, `RC` reception, `TP` ta-portal, …). A new requirement takes the next free number; numbers are never reused or lettered.

**Spec rules.**
- A behaviour change updates `spec/requirements.md` in the same commit.
- Every requirement is named in a test title (`describe('R4 decideCardRequest', …)`), or its line says why not (`_Untested: <reason>._`). `npm run lint` runs `check:trace`, which fails on a requirement with neither.
- What a spec asks for but the code doesn't do yet goes under **Known gaps** at the end of the spec. Don't rewrite the spec to match a bug.
- Request bodies are defined once, in `shared/src/api.ts`.
- Agent instructions (`AGENTS.md`, `CLAUDE.md`, `.claude/`, `.agents/`, `.cursor/`) are generated: edit `.factory/` and run `npm run factory:gen`.
- Tick a task only once its code exists. Manual checks are recorded in [`docs/VERIFICATION.md`](docs/VERIFICATION.md).

## Modules
**Server:** auth · settings · audit · notifications · cards · ta-import · interviews · verification · allocation · visitors · jobs
**Client:** shell · kiosk · reception · ta-portal · admin

## Getting started (development)

Needs Node 22 (`nvm use`) and PostgreSQL 16 running locally.

```bash
nvm use
npm install
cp server/.env.example server/.env      # set DATABASE_URL, secrets (openssl rand -hex 32), admin
npm run db:generate -w @vr/server       # Prisma client → server/src/generated
npm run db:migrate                      # apply migrations
npm run db:seed                         # admin, 30 cards, sample candidates

npm run dev:server                      # API on http://localhost:4000
npm run dev:client                      # UI on http://localhost:3000 (proxies /api to the API)
```

| Command | What it does |
|---|---|
| `npm run test:smoke` | Phase 0 toolchain tests only |
| `npm test` | Every unit test in all workspaces (server with the allocation coverage gate) |
| `npm run test:db` | Database tests against a real Postgres (see below) |
| `npm run test:unit -w @vr/server -- src/modules/<m>` | One server module's tests, without the coverage gate (it fails on a partial run) |
| `npm run lint` | Lint for all workspaces, then `check:trace` (every requirement has a test or an `_Untested_` note), `factory:check` (generated files match `.factory/`), `factory:sense -- --all` and `factory:audit-check` |
| `npm run typecheck` | Types for all workspaces, tests included |
| `npm run build` | Server bundle (`server/dist`) and Next standalone build |
| `docker compose up -d --build` | Production stack on the on-prem VM (see `.env.example`) |

### Database tests
Unit tests use fake repositories. The rules only Postgres can enforce (the partial unique indexes behind the card-issue race, transactions) and the full candidate flow over HTTP are in `*.db.test.ts`, run by `npm run test:db`.

```bash
createdb visitor_registry_test     # once; the role needs CREATEDB, or ask a DBA
# server/.env: TEST_DATABASE_URL=postgresql://…/visitor_registry_test
npm run test:db                     # migrates the test database, then runs the tests
```

The tests delete every row in that database, so the harness refuses any database whose name doesn't end in `_test`.

## Factory commands

What each one does with a change is in [`changes/README.md`](changes/README.md); setup is in [setup journey](docs/factory/setup-journey.md).

| Command | What it does |
|---|---|
| `npm run factory:scan` | Detect setup answers from the repository; never overwrites a person's answer |
| `npm run factory:init [-- --session <n>]` | Scan, then ask the open setup questions at a terminal |
| `npm run factory:config -- get\|set\|confirm\|missing\|show …` | Read or write one setup answer, checked against the question bank |
| `npm run factory:validate [-- --probe]` | Required answers present, values valid, named secrets set; `--probe` calls each healthcheck |
| `npm run factory:gen [-- --preview]` | Generate agent files, the setup question list, and CODEOWNERS and hooks once answered |
| `npm run factory:check` | Fail if a generated file is missing, edited or stale |
| `npm run new:change -- <slug> --lane <lane>` | Create `changes/F-<nnn>-<slug>/ticket.md` and its audit log |
| `npm run factory:triage -- F-<nnn>` | Score the ticket's signals, set the tier, add the tier's files |
| `npm run factory:sense -- <path>… \| --all` | Check change documents and ADRs: sections, IDs, acceptance criteria, status, secrets, task graph, trace |
| `npm run factory:approve -- F-<nnn> <gate>` | A person approves (or `--reject`s) a gate; terminal only |
| `npm run factory:advance -- F-<nnn> <state>` | Move a change forward once its gates and documents allow |
| `npm run factory:status [-- F-<nnn>]` | Changes in flight, or one change's gates, documents, tasks and events |
| `npm run factory:tasks -- F-<nnn>` | Tasks ready now and the batches that can run in parallel |
| `npm run factory:next -- --role <role>` | The next work for a role; `--start <task>` and `--release <task>` within the WIP limit |
| `npm run factory:blocker -- F-<nnn> "<text>"` | Raise a blocker (`--resolve B<n>` clears it); with no arguments, every open blocker |
| `npm run factory:dsr` | Draft your daily status report from repository records (never sends) |
| `npm run factory:close -- F-<nnn>` | Close a released change and move it to `changes/archive/` |
| `npm run factory:baseline` | Record untested requirements per module; with ENG-11 = ratchet, `check:trace` then fails on any increase |
| `npm run factory:commit-check [-- --base <ref>]` | New commits and the branch name follow the git strategy ([git](docs/factory/git.md)); with squash merges, the pull request title |
| `npm run factory:resume` | The newest context handoff and how to continue from it in a new session |
| `npm run factory:audit-check` | Audit logs are valid and append-only against `origin/main` |

## Status
All 16 modules are implemented. On 2026-12-15 these passed: shared 8, server 257 and client 77 unit tests, 3 database tests, typecheck, lint (with `check:trace`) and both builds. Docker Compose is written but has not been run (Docker isn't on the build machine). What each spec asks for but the code doesn't do yet is listed under **Known gaps** at the end of that spec. Manual checks and their results are in [`docs/VERIFICATION.md`](docs/VERIFICATION.md).

### API map
| Prefix | Module |
|---|---|
| `/api/auth` | login, logout, me, users |
| `/api/settings` | read (staff), update (admin) |
| `/api/cards` | inventory, register, lost/found/retire |
| `/api/imports` | TA schedule upload, history, `template.xlsx` |
| `/api/interviews` | today, round results, walk-ins, cancel |
| `/api/verification` | QR check, photo ID, invites (`?format=csv` or `zip`) |
| `/api/visits` | check-in, issue-card, check-out, photo-id, deny, queue, inside, backfill |
| `/api/allocation` | `GET /pool` (state, wait, capacity), `POST /booking-check` |
| `/api/notifications` | open alerts, ack, `GET /stream` (SSE) |
| `/api/audit`, `/api/jobs/status` | admin |
