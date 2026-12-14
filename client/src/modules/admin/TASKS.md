# admin (client): tasks

**Depends on:** `shell`, server `settings`, `auth` (users), `cards`, `audit`, `jobs` (status). The capacity maths comes from the shared pure module (see the phase 0 note in the root `TASKS.md`).
**Blocks:** nothing, but the pilot needs `SettingsForm` to tune parameters.

## Tasks
- [ ] AM1. `SettingsForm`: grouped sections, percentage ↔ fraction mapping, client validation (a zod schema shared with the server, or mirrored), dirty tracking, PATCH of changed keys, server field-error mapping.
- [ ] AM2. `CapacityPreview`, using the shared `expectedStayHours` and `maxCandidateSlotsPerHour`.
- [ ] AM3. `UsersTable` with create, role change, deactivate (not self) and password reset.
- [ ] AM4. `CardInventory`: counts, table with holder, range registration, lost/found/retire with confirmation.
- [ ] AM5. `AuditLogViewer`: filters, pagination, JSON details.
- [ ] AM6. `JobStatus` panel on `/admin`.
- [ ] AM7. Pages under `app/admin/*` with `RequireRole(['ADMIN'])`.

## Done when
- `npx vitest run src/modules/admin` is green.
- Changing the show-up rate here changes the reception pool counter within 2 s.
