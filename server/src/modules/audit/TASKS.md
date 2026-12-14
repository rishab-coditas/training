# audit: tasks

**Depends on:** phase 0 (Prisma `AuditLog` model).
**Blocks:** nothing hard. Every module calls `audit.record`, so build it early (first or second, alongside `allocation`).

## Tasks
- [ ] AD1. Add the `AuditLog` model with an index on `(createdAt)`, `(entityType, entityId)` and `(actorUserId)`, plus a migration.
- [ ] AD2. `audit.redact.ts`: recursive, does not change its input, case-insensitive key match.
- [ ] AD3. `AuditAction` union type and constant list (see the spec).
- [ ] AD4. `audit.repository.ts`: `insert(row, tx?)`, `find(filters)`, `anonymiseOlderThan(cutoff)`.
- [ ] AD5. `audit.service.ts`: `createAuditService({ auditRepo, clock })` → `record`, `query`, `anonymiseOlderThan`.
- [ ] AD6. `audit.routes.ts`: `GET /api/audit` (ADMIN), zod-validated query string.
- [ ] AD7. DB-level guard: revoke UPDATE/DELETE on `AuditLog` from the app role, except through the `anonymise` SQL function (an ops note in a migration comment).

## Done when
- `npx vitest run src/modules/audit` is green.
