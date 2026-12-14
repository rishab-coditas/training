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

## Files to create
`auth.service.ts`, `auth.routes.ts`, `auth.middleware.ts`, `auth.repository.ts`, `password.ts`, `auth.types.ts`

## Functional requirements
- **R1 Passwords** are hashed with argon2id (`hashPassword`, `verifyPassword`). Plain text is never stored or logged.
- **R2 `login(email, password)`** → `{ token, user: { id, name, role } }`:
  - The email is matched case-insensitively.
  - A wrong email or password throws `InvalidCredentialsError`, with the same message either way (no user enumeration).
  - An inactive user throws `InvalidCredentialsError`.
  - A successful login resets `failedLogins` to 0.
- **R3 Lockout:** 5 failed attempts in a row lock the account for 15 min (`lockedUntil`). A login while locked throws `AccountLockedError`, even with the right password.
- **R4 Token:** a JWT (HS256) signed with `AUTH_SECRET`, holding `{ sub, role }`:
  - lifetime 12 h for staff roles and 30 days for `KIOSK`
  - set as an httpOnly, SameSite=Strict cookie `vr_session`
- **R5 `requireRole(...roles)` middleware:**
  - no cookie or invalid/expired token → 401
  - valid token but role not listed → 403
  - otherwise `req.user = { id, role }` and `next()`
  - `ADMIN` passes every `requireRole` check
- **R6 Endpoints:**
  - `POST /api/auth/login`
  - `POST /api/auth/logout` (clears the cookie)
  - `GET /api/auth/me`
  - `POST /api/auth/users` (ADMIN): create user
  - `PATCH /api/auth/users/:id` (ADMIN): role, active, password reset
- **R7 Audit:** every login success or failure, lockout and user change writes an audit entry. Passwords never appear in audit details.
- **R8 Seed:** the first startup with an empty users table creates an ADMIN from `ADMIN_EMAIL` and `ADMIN_PASSWORD` env vars.

## Non-functional
- Login responds in under 300 ms on the reference VM. The argon2 cost is tuned for that.
- `clock` is injected so lockout and expiry can be tested.

## Out of scope
- SSO/LDAP. It can be added later behind the same `login` interface.
- Biometric gate integration.
