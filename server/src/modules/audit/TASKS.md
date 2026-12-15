# audit: tasks

**Depends on:** phase 0 (Prisma `AuditLog` model).
**Blocks:** nothing hard. Every module calls `audit.record`, so build it early (first or second, alongside `allocation`).

## Tasks
- [x] AD1. Add the `AuditLog` model with an index on `(createdAt)`, `(entityType, entityId)` and `(actorUserId)`, plus a migration.
  - Done in the phase 0 `init` migration, which created every model.
- [x] AD2. `audit.redact.ts`: recursive, does not change its input, case-insensitive key match.
- [x] AD3. `AuditAction` union type and constant list (see the spec).
- [x] AD4. `audit.repository.ts`: `insert(row, tx?)`, `find(filters)`, `anonymiseOlderThan(cutoff)`.
- [x] AD5. `audit.service.ts`: `createAuditService({ auditRepo, clock })` → `record`, `query`, `anonymiseOlderThan`.
- [x] AD6. `audit.routes.ts`: `GET /api/audit` (ADMIN), zod-validated query string.
- [ ] AD7. DB-level guard: revoke UPDATE/DELETE on `AuditLog` from the app role, except through the `anonymise` SQL function (an ops note in a migration comment).
  - Not done: no REVOKE or SQL function yet. See the spec's known gaps.

## Done when
- `npx vitest run src/modules/audit` is green. **Automated** (`npm test`).

## Open work
The unchecked tasks above, and the **Known gaps** at the end of `spec/requirements.md`.
