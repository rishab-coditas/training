# auth: requirements

## Purpose
Handles logins and role-based access for an on-prem, LAN-only app. Company SSO is out of scope for the pilot (see "Out of scope").

## Roles
| Role | Can do |
|---|---|
| `ADMIN` | Everything, including settings, users, card inventory, audit log |
| `RECEPTION` | Check visitors in and out, issue and return cards, verify photo ID, backfill paper-register entries |
| `TA` | Import sheets, approve walk-ins, record round results, booking-cap planner |
| `INTERVIEWER` | Record results for rounds on their own panel |
| `KIOSK` | A device account. It can only call kiosk endpoints: QR check-in, vendor registration, wait estimate |

## Functional requirements
- **R1 Passwords** are hashed with argon2id (`hashPassword`, `verifyPassword`). Plain text is never stored or logged.
- **R2 `login(email, password)`** → `{ token, user: { id, name, role } }`. The route returns only `{ user }`; the token goes in the cookie (R4):
  - The email is matched case-insensitively.
  - A wrong email or password throws `InvalidCredentialsError`, with the same message either way (no user enumeration).
  - An inactive user throws `InvalidCredentialsError`.
  - A successful login resets `failedLogins` to 0.
  - A stored role the app doesn't recognise is treated as invalid credentials.
- **R3 Lockout:** 5 failed attempts in a row lock the account for 15 min (`lockedUntil`). A login while locked throws `AccountLockedError` (423), even with the right password. Once the lock has expired, the failure count starts again from 0.
- **R4 Token:** a JWT (HS256) signed with `AUTH_SECRET`, holding `{ sub, role, name }`:
  - lifetime 12 h for staff roles and 30 days for `KIOSK`
  - set as an httpOnly, SameSite=Strict cookie `vr_session`
- **R5 `requireRole(...roles)` middleware:**
  - no cookie or invalid/expired token → 401
  - valid token but role not listed → 403
  - otherwise `req.user = { id, role }` and `next()`
  - `ADMIN` passes every `requireRole` check
- **R6 Endpoints:** _Untested: router has no HTTP test._
  - `POST /api/auth/login`
  - `POST /api/auth/logout` (clears the cookie)
  - `GET /api/auth/me` (any role): the session's claims from the token, not a database read
  - `GET /api/auth/users` (ADMIN): list users
  - `POST /api/auth/users` (ADMIN): create user
  - `PATCH /api/auth/users/:id` (ADMIN): role, active, password reset
  - Passwords are at least 12 characters. A duplicate email is 409 `DUPLICATE_USER`. An admin can't deactivate their own account.
  - Request bodies are defined in `shared/src/api.ts`.
- **R7 Audit:** every login success or failure, lockout and user change writes an audit entry. Passwords never appear in audit details.
- **R8 Seed:** the first startup with an empty users table creates an ADMIN from `ADMIN_EMAIL` and `ADMIN_PASSWORD` env vars. _Untested: startup seed has no test._

## Non-functional
- Login responds in under 300 ms on the reference VM. The argon2 cost is tuned for that.
- `clock` is injected so lockout and expiry can be tested.

## Out of scope
- SSO/LDAP. It can be added later behind the same `login` interface.
- Biometric gate integration.

## Known gaps (spec not yet met)
- **R2 (no user enumeration):** an unknown or inactive email skips the argon2 work (`verifyPassword('')` returns at once), so it answers faster than a wrong password and the two can be told apart by timing.
- **R7:** a login with an unknown email, an inactive user or a locked account writes no audit entry.
- Deactivating a user or changing their role doesn't end sessions already issued. They last until the token expires (12 h, or 30 days for KIOSK), because the middleware checks only the token.
- "Done when" asks for a check that lists unprotected routes; none exists yet. By hand: only `POST /api/auth/login`, `POST /api/auth/logout` and `GET /api/health` are unguarded.
