# ta-import: tasks

**Depends on:** phase 0 (Prisma `ImportBatch`, `Candidate`, `InterviewRound`), `settings` (timezone, office hours, sheets config), `audit`, `notifications`, `auth`.
**Blocks:** `interviews` has nothing to work with until candidates exist. `jobs` (sheet sync and watched folder). `ta-portal` upload screen.

## Tasks
- [ ] TI1. Add the `ImportBatch` model. `Candidate.externalId` unique. A migration.
- [ ] TI2. `ta-import.parser.ts`: `parseSpreadsheet` (`exceljs` for xlsx, `csv-parse` for csv), `mapHeaders` with aliases, size limits.
- [ ] TI3. `ta-import.validator.ts`: field rules, round normalisation, date and time parsing in `settings.timezone` (`date-fns-tz`), grouping, round order and overlap checks, office-hours warnings, skip-whole-candidate rule.
- [ ] TI4. `ta-import.repository.ts`: `findByExternalIds` (with rounds), `create` (candidate and rounds), `update` (only rounds still PENDING).
- [ ] TI5. `ta-import.service.ts`: `importSchedule` with the diff (created, updated, unchanged, skipped), batch record, audit, IMPORT_FAILED notification, all in one transaction.
- [ ] TI6. `sources/google-sheets.source.ts`: an adapter around `googleapis` sheets `values.get`. A disabled guard. The client is injected so it can be tested.
- [ ] TI7. `ta-import.routes.ts`: upload (`multer` in-memory, 5 MB limit), list, detail, template download.
- [ ] TI8. Template generator: an xlsx with the agreed headers and one example row.
- [ ] TI9. Fixture files under `tests/fixtures/` (a valid xlsx, a csv with a BOM, a sheet with errors) for parser tests.

## Done when
- `npx vitest run src/modules/ta-import` is green.
- TA uploads the real sheet from last week (anonymised) and gets a correct summary.
