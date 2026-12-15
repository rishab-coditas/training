# Visitor Registry

An on-prem web app that hands out a limited pool of **30 visitor cards** by priority. It sorts interview candidates (from the TA sheet) from other visitors (couriers, vendors), checks candidates against a signed QR invite, and holds cards for candidates who are due soon.

**Stack:** Next.js (client) · Node.js + Express (server) · PostgreSQL (Prisma) · pg-boss · Vitest

## Where to read
| Read this | For |
|---|---|
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Modules, data model, allocation formula, request flow, on-prem constraints |
| [`docs/OPEN-ASSUMPTIONS.md`](docs/OPEN-ASSUMPTIONS.md) | Numbers still to confirm with the business (pass rates, office hours…) |
| [`TASKS.md`](TASKS.md) | Phase 0 scaffolding and build order |
| `server/src/modules/<m>/` and `client/src/modules/<m>/` | Each module's `spec/requirements.md`, `tests/*.test.ts(x)` and `TASKS.md` |

**IDs.** Requirements are `R<n>`, numbered within their module (`allocation R4`). Assumptions are `ASM-<n>`. Tasks carry a module prefix that is unique across the repo (`AL` allocation, `RC` reception, `TP` ta-portal, …). A new requirement takes the next free number; numbers are never reused or lettered.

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
| `npm run lint` | Lint for all workspaces |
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

## Status
All 16 modules are implemented (2026-12-14): shared 8, server 238 and client 77 unit tests pass, and typecheck, lint and both builds are clean. The API and UI were smoke-tested end to end against a local Postgres. Docker Compose is written but not yet run (Docker wasn't available on the build machine). See `TASKS.md` for what's left before the pilot.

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
