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
| `npm run test:smoke` | Phase 0 toolchain tests (pass today) |
| `npm test` | Every test, including module tests that fail until each module is built |
| `npm run lint` | Lint for all workspaces (passes today) |
| `npm run typecheck` | Types for all workspaces. Reports "Cannot find module" in module tests until each module is built. |
| `docker compose up -d --build` | Production stack on the on-prem VM (see `.env.example`) |

## Status
Phase 0 (scaffolding) is done. No module is implemented yet. The module unit tests are written ahead of the code and fail until each module is built. See `TASKS.md` for the build order.
