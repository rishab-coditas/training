# ta-import: tasks

**Depends on:** phase 0 (Prisma `ImportBatch`, `Candidate`, `InterviewRound`), `settings` (timezone, office hours, sheets config), `audit`, `notifications`, `auth`.
**Blocks:** `interviews` has nothing to work with until candidates exist. `jobs` (sheet sync and watched folder). `ta-portal` upload screen.

## Tasks
- [x] TI1. Add the `ImportBatch` model. `Candidate.externalId` unique. A migration.
  - Done in the phase 0 `init` migration, which created every model.
- [x] TI2. `ta-import.parser.ts`: `parseSpreadsheet` (`exceljs` for xlsx, `csv-parse` for csv), `mapHeaders` with aliases, size limits.
- [x] TI3. `ta-import.validator.ts`: field rules, round normalisation, date and time parsing in `settings.timezone` (`date-fns-tz`), grouping, round order and overlap checks, office-hours warnings, skip-whole-candidate rule.
  - Done differently: `Intl` helpers in `lib/time.ts` instead of `date-fns-tz`.
- [x] TI4. `ta-import.repository.ts`: `findByExternalIds` (with rounds), `create` (candidate and rounds), `update` (only rounds still PENDING).
- [ ] TI5. `ta-import.service.ts`: `importSchedule` with the diff (created, updated, unchanged, skipped), batch record, audit, IMPORT_FAILED notification, all in one transaction.
  - Partial: the audit entry and notification run after the commit.
- [x] TI6. `sources/google-sheets.source.ts`: an adapter around `googleapis` sheets `values.get`. A disabled guard. The client is injected so it can be tested.
  - Done differently: `google-auth-library` over REST instead of `googleapis`.
- [x] TI7. `ta-import.routes.ts`: upload (`multer` in-memory, 5 MB limit), list, detail, template download.
- [x] TI8. Template generator: an xlsx with the agreed headers and one example row.
- [ ] TI9. Fixture files under `tests/fixtures/` (a valid xlsx, a csv with a BOM, a sheet with errors) for parser tests.
  - Not done: no fixture files; the BOM CSV is built inline in the test.

## Done when
- `npx vitest run src/modules/ta-import` is green. **Automated** (`npm test`).
- TA uploads the real sheet from last week (anonymised) and gets a correct summary. **Manual, not yet done.**

## Open work
The unchecked tasks above, and the **Known gaps** at the end of `spec/requirements.md`.
