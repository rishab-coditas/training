# jobs: tasks

**Depends on:** `interviews`, `cards`, `ta-import`, `visitors` (retention repo), `notifications`, `audit`, `settings`. **Build this last among the server modules.**
**Blocks:** nothing, but the pilot needs no-show release and overdue alerts running.

## Tasks
- [ ] J1. Add `pg-boss`. It creates its own schema at boot (`boss.start()`), separate from Prisma migrations.
- [ ] J2. `handlers/no-show.job.ts`
- [ ] J3. `handlers/overdue-cards.job.ts`
- [ ] J4. `handlers/sheet-sync.job.ts`
- [ ] J5. `handlers/watched-folder.job.ts`, with a small `fs` adapter (list with mtime, read, move with mkdir -p) so it can be tested.
- [ ] J6. `handlers/retention.job.ts`, plus repository methods `anonymiseVisitsBefore` and `anonymiseCandidatesBefore` (only closed records).
- [ ] J7. `jobs.registry.ts`: cron expressions, `singletonKey`, retry policy, timezone, re-register on `settings.changed`.
- [ ] J8. Store the last run per job (a pg-boss archive, or a small `JobRun` table) and expose `GET /api/jobs/status` (ADMIN).
- [ ] J9. Graceful shutdown: `boss.stop()` on SIGTERM (Docker stop).

## Done when
- `npx vitest run src/modules/jobs` is green.
- On a dev stack, a candidate scheduled 31 min ago drops out of the reserved count within 5 min with nobody touching anything.
