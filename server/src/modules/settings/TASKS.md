# settings: tasks

**Depends on:** phase 0 (Prisma `Setting` model), `auth` (`requireRole`), `audit` (interface), `cards.countActive` (an interface; fake it until `cards` exists).
**Blocks:** `allocation` routes, `interviews`, `visitors`, `jobs`, `admin` UI.

## Tasks
- [ ] ST1. Add the `Setting` model (key PK, value JSONB, updatedBy, updatedAt) and a migration.
  - Done in the phase 0 `init` migration, which created every model. Partial: `updatedBy` is always null.
- [x] ST2. `settings.defaults.ts`: `DEFAULT_SETTINGS`, typed, matching the spec table.
- [x] ST3. `settings.schema.ts`: a zod schema with cross-field refinements (buffer vs card count, min ≤ buffer, hours increasing, office hours order, sheets/folder required fields, IANA timezone via `Intl.supportedValuesOf`).
  - Done differently: the timezone is checked with `Intl.DateTimeFormat`; the buffer-vs-card-count rule is in the service.
- [x] ST4. `settings.repository.ts`: `readAll`, `upsertMany`.
- [x] ST5. `settings.service.ts`: `getAll`, `get`, `update` (diff → upsert changed keys → audit per key → emit), in-memory cache.
- [x] ST6. `toAllocationSettings` mapper.
- [x] ST7. `settings.routes.ts`: GET (ADMIN/RECEPTION/TA), PATCH (ADMIN), mapping 422 to field errors.

## Done when
- `npx vitest run src/modules/settings` is green. **Automated** (`npm test`).
- Changing `showUpRate` in the admin UI changes `GET /api/allocation/pool` straight away, with no restart. **Not met** for open screens (see the spec's known gaps); a fresh request sees it at once.

## Open work
The unchecked tasks above, and the **Known gaps** at the end of `spec/requirements.md`.
