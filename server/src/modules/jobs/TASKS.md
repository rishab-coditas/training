# jobs: tasks

**Depends on:** `interviews`, `cards`, `ta-import`, `visitors` (retention repo), `notifications`, `audit`, `settings`. **Build this last among the server modules.**
**Blocks:** nothing, but the pilot needs no-show release and overdue alerts running.

## Tasks
- [x] J1. Add `pg-boss`. It creates its own schema at boot (`boss.start()`), separate from Prisma migrations.
- [x] J2. `handlers/no-show.job.ts`
- [x] J3. `handlers/overdue-cards.job.ts`
- [x] J4. `handlers/sheet-sync.job.ts`
- [x] J5. `handlers/watched-folder.job.ts`, with a small `fs` adapter (list with mtime, read, move with mkdir -p) so it can be tested.
- [x] J6. `handlers/retention.job.ts`, plus repository methods `anonymiseVisitsBefore` and `anonymiseCandidatesBefore` (only closed records).
- [x] J7. `jobs.registry.ts`: cron expressions, `singletonKey`, retry policy, timezone, re-register on `settings.changed`.
- [ ] J8. Store the last run per job (a pg-boss archive, or a small `JobRun` table) and expose `GET /api/jobs/status` (ADMIN).
  - Partial: last runs are kept in memory and lost on restart.
- [x] J9. Graceful shutdown: `boss.stop()` on SIGTERM (Docker stop).

## Done when
- `npx vitest run src/modules/jobs` is green. **Automated** (`npm test`).
- A candidate scheduled 31 min ago drops out of the reserved count within 5 min. **Automated** in the engine (allocation R1 test: released at 31 min late, with or without the job).

## Open work
The unchecked tasks above, and the **Known gaps** at the end of `spec/requirements.md`.
