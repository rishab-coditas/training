# auth: tasks

**Depends on:** phase 0 (Prisma `User` model), `audit` (an interface is enough; pass a fake until `audit` exists).
**Blocks:** every route in every other module (`requireRole`).

## Tasks
- [x] AU1. Add the `User` model and `Role` enum to the Prisma schema, plus a migration.
  - Done in the phase 0 `init` migration, which created every model.
- [x] AU2. `password.ts`: argon2id `hashPassword` and `verifyPassword`.
- [x] AU3. `auth.types.ts`: `Role`, `InvalidCredentialsError`, `AccountLockedError`, `SessionUser`.
- [x] AU4. `auth.repository.ts`: `findByEmail`, `findById`, `create`, `update`, `recordFailedLogin`, `resetFailedLogins`.
- [x] AU5. `auth.service.ts`: `createAuthService({ usersRepo, audit, clock, secret })` with `login`, `verifyToken`, `createUser`, `updateUser`.
- [x] AU6. Lockout logic (5 failures, 15 min), driven by the injected clock.
- [x] AU7. `auth.middleware.ts`: `requireRole(deps, ...roles)` with ADMIN override; reads the `vr_session` cookie.
- [x] AU8. `auth.routes.ts`: login, logout, me, user create/update, with zod body validation.
- [x] AU9. Admin seed on startup from env vars (R8).
- [ ] AU10. supertest route test: login sets the cookie and `/me` returns the user.
  - Partial: the database tests log in over HTTP and use the cookie, but nothing asserts `/me`.

## Done when
- `npx vitest run src/modules/auth` is green. **Automated** (`npm test`).
- Every other router mounts `requireRole`. **Not automated yet.** Checked by hand: only login, logout and health are unguarded.

## Open work
The unchecked tasks above, and the **Known gaps** at the end of `spec/requirements.md`.
