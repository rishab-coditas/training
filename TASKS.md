# Visitor Registry: master task list

Each module has its own `TASKS.md`. This file covers **phase 0** (project scaffolding, which nothing else can start without) and the **build order** across modules.

> **Status: phase 0 and all 16 modules built (2026-12-14).** On 2026-12-15 every unit test (shared 8, server 257, client 77) and database test (3) passed, and typecheck, lint, `check:trace` and both builds were clean. Open: tasks AD7, AU10, ST1, N2, TI5, TI9, VI7, J8, K6 and K7, the **Known gaps** in each spec, and for M3: run Docker Compose on the VM, test with a real tablet and scanner, and import the real TA sheet. Manual checks are logged in `docs/VERIFICATION.md`.

## Phase 0: scaffolding ✅
- [x] P0.1 Root `package.json` with npm workspaces (`shared`, `server`, `client`), Node 22 (`.nvmrc`), TypeScript 6.0, ESLint 10 (flat config) and Prettier.
  - TypeScript is pinned to `~6.0`, because typescript-eslint and eslint-config-next don't support 6.1+ or 7 yet.
- [x] P0.2 `shared/` workspace with `src/types.ts` (roles, visitor/round/card enums, decision actions, API error body).
  - Moved to later steps because they're business logic, not scaffolding:
    - `shared/src/capacity.ts` → built in **allocation** (step 1)
    - `shared/src/rounds.ts` → built in **ta-import** (step 7)
- [x] P0.3 `server/`:
  - Express 5 with helmet, cookie-parser, pino/pino-http, and a 1 MB JSON limit
  - env validation (`src/config/env.ts`)
  - a central error handler following the ARCHITECTURE error contract (`src/lib/errors.ts`, `AppError` base class)
  - an injectable `Clock`
  - `GET /api/health` with a DB check
  - graceful shutdown
  - production bundle via tsup
- [x] P0.4 Prisma 7.10 schema with every model and the first migration `init`:
  - The migration includes hand-written partial unique indexes on `CardAssignment`. A follow-up check confirmed Prisma sees no drift.
  - The seed is safe to run more than once: it adds the admin from `.env`, cards `C-01`…`C-30`, and 3 sample candidates for today (not in production).
- [x] P0.5 `client/`: Next.js 16 App Router, React 19, Tailwind 4, standalone output, `/api` rewrite to Express, `transpilePackages: ['@vr/shared']`.
  - Production builds type-check through `tsconfig.build.json`, which excludes tests.
- [x] P0.6 Vitest 5 in all three workspaces. The client uses jsdom, React Testing Library and jest-dom. Root scripts: `test`, `test:smoke`, `test:server`, `test:client`, `typecheck`, `lint`.
- [x] P0.7 `docker-compose.yml` (postgres 16, server, client, nginx proxy with an SSE location), Dockerfiles, `.env.example` files.
  - **Not yet run:** Docker isn't installed on the dev machine. The first real test is on the on-prem VM.
- [x] P0.8 `git init`, `.gitignore`, first commit.

### Phase 0 notes for later steps
- `noUncheckedIndexedAccess` is off. The tests index arrays heavily, and it isn't part of `strict`.
- Prisma 7 needs the `@prisma/adapter-pg` driver adapter. The client is generated into `server/src/generated/prisma` (gitignored), so run `npm run db:generate -w @vr/server` after cloning.
- The production server image runs `prisma migrate deploy` on start. The admin is created by the **auth** module at startup (auth R8). Cards are registered through the admin UI or by running the seed from a dev machine.

## Build order ✅ (each step's tests should be green before the next starts)

| Step | Module | Why here |
|---|---|---|
| 1 | `server/allocation` | Pure. Pins down the business rules everything else uses. No database needed. |
| 2 | `server/audit` | Every other module writes to it. |
| 3 | `server/auth` | Every route needs `requireRole`. |
| 4 | `server/settings` | Allocation, interviews and jobs read from it. |
| 5 | `server/notifications` | Used by cards, interviews and verification. |
| 6 | `server/cards` | The physical pool and the `inUse` count. |
| 7 | `server/ta-import` | Creates candidates and rounds. |
| 8 | `server/interviews` | Rounds, results, walk-ins, no-shows. |
| 9 | `server/verification` | QR invites, photo ID. |
| 10 | `server/visitors` | Ties it all together. |
| 11 | `server/jobs` | Automation on top of the above. |
| 12 | `client/shell` | Login, API client, SSE hook. |
| 13 | `client/reception` | The screen the pilot depends on most. |
| 14 | `client/kiosk` | Self check-in. |
| 15 | `client/ta-portal` | Import, results, walk-ins, planner. |
| 16 | `client/admin` | Tuning during the pilot. |

The client modules (12–16) can run in parallel with server steps 6–11 if a second developer is available. They mock the API in their tests.

## Milestones
- **M1, rules proven:** steps 1–4 green. The allocation numbers match the planning session (6 free at 24/30, a cap of 8 an hour, an expected stay of ≈ 2.975 h).
- **M2, desk works:** steps 5–10 and 12–13. Reception can check in, issue and return with a scanner.
- **M3, pilot-ready:** everything, Docker Compose on the on-prem VM, the real TA sheet imported, 30 cards labelled.
- **Pilot (2 weeks):** tune `passRates`, `showUpRate`, `otherVisitorBuffer` and `holdBackWindowMinutes` from real data. Close the open assumptions in `docs/product/OPEN-ASSUMPTIONS.md`.
