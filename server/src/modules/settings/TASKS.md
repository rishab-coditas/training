# settings: tasks

**Depends on:** phase 0 (Prisma `Setting` model), `auth` (`requireRole`), `audit` (interface), `cards.countActive` (an interface; fake it until `cards` exists).
**Blocks:** `allocation` routes, `interviews`, `visitors`, `jobs`, `admin` UI.

## Tasks
- [ ] ST1. Add the `Setting` model (key PK, value JSONB, updatedBy, updatedAt) and a migration.
- [ ] ST2. `settings.defaults.ts`: `DEFAULT_SETTINGS`, typed, matching the spec table.
- [ ] ST3. `settings.schema.ts`: a zod schema with cross-field refinements (buffer vs card count, min ≤ buffer, hours increasing, office hours order, sheets/folder required fields, IANA timezone via `Intl.supportedValuesOf`).
- [ ] ST4. `settings.repository.ts`: `readAll`, `upsertMany`.
- [ ] ST5. `settings.service.ts`: `getAll`, `get`, `update` (diff → upsert changed keys → audit per key → emit), in-memory cache.
- [ ] ST6. `toAllocationSettings` mapper.
- [ ] ST7. `settings.routes.ts`: GET (ADMIN/RECEPTION/TA), PATCH (ADMIN), mapping 422 to field errors.

## Done when
- `npx vitest run src/modules/settings` is green.
- Changing `showUpRate` in the admin UI changes `/api/allocation/state` straight away, with no restart.
