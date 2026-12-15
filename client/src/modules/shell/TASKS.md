# shell (client): tasks

**Depends on:** phase 0 (Next.js app, Tailwind, Vitest + jsdom + RTL setup), server `auth` routes.
**Blocks:** every other client module.

## Tasks
- [x] SH1. `api-client.ts`: `createApiClient`, `ApiError`, plus a default instance with `onUnauthorized` → `window.location.assign('/login')`.
- [x] SH2. `session.ts`: `homeFor`, and `getSession()` for server components (forwards the cookie to `GET /api/auth/me`).
- [x] SH3. `client/middleware.ts`: redirect to `/login` when the `vr_session` cookie is missing (except `/login` and static assets).
  - Done differently: Next 16 renamed middleware to proxy, so the file is `client/src/proxy.ts`.
- [x] SH4. `components/LoginForm.tsx` and `app/login/page.tsx`, routing to `homeFor(role)` on success.
- [x] SH5. `components/RequireRole.tsx`.
- [x] SH6. `hooks/useEventStream.ts`.
- [x] SH7. `components/AppLayout.tsx`: header, logout, live-status dot. A separate full-screen layout for `/kiosk` (no header).
- [x] SH8. Shared UI primitives in `client/src/components/ui/`: Button, Input, Select, Dialog, Badge, Table, Alert. Tailwind and accessible.

## Done when
- `npx vitest run src/modules/shell` is green. **Automated** (`npm test`).
- Logging in as each role lands on the right home page. **Automated** for `homeFor`; the real login: **manual, not yet recorded.**
- An expired cookie sends you to `/login`. **Manual, not yet recorded** (the proxy has no test).

## Open work
The unchecked tasks above, and the **Known gaps** at the end of `spec/requirements.md`.
