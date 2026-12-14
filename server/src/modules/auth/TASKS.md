# auth: tasks

**Depends on:** phase 0 (Prisma `User` model), `audit` (an interface is enough; pass a fake until `audit` exists).
**Blocks:** every route in every other module (`requireRole`).

## Tasks
- [ ] AU1. Add the `User` model and `Role` enum to the Prisma schema, plus a migration.
- [ ] AU2. `password.ts`: argon2id `hashPassword` and `verifyPassword`.
- [ ] AU3. `auth.types.ts`: `Role`, `InvalidCredentialsError`, `AccountLockedError`, `SessionUser`.
- [ ] AU4. `auth.repository.ts`: `findByEmail`, `findById`, `create`, `update`, `recordFailedLogin`, `resetFailedLogins`.
- [ ] AU5. `auth.service.ts`: `createAuthService({ usersRepo, audit, clock, secret })` with `login`, `verifyToken`, `createUser`, `updateUser`.
- [ ] AU6. Lockout logic (5 failures, 15 min), driven by the injected clock.
- [ ] AU7. `auth.middleware.ts`: `requireRole(deps, ...roles)` with ADMIN override; reads the `vr_session` cookie.
- [ ] AU8. `auth.routes.ts`: login, logout, me, user create/update, with zod body validation.
- [ ] AU9. Admin seed on startup from env vars (R8).
- [ ] AU10. supertest route test: login sets the cookie and `/me` returns the user.

## Done when
- `npx vitest run src/modules/auth` is green.
- Every other router mounts `requireRole`. Phase 0 adds a lint check or a test that lists unprotected routes.
