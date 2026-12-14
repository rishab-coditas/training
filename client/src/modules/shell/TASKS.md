# shell (client): tasks

**Depends on:** phase 0 (Next.js app, Tailwind, Vitest + jsdom + RTL setup), server `auth` routes.
**Blocks:** every other client module.

## Tasks
- [ ] SH1. `api-client.ts`: `createApiClient`, `ApiError`, plus a default instance with `onUnauthorized` → `window.location.assign('/login')`.
- [ ] SH2. `session.ts`: `homeFor`, and `getSession()` for server components (forwards the cookie to `GET /api/auth/me`).
- [ ] SH3. `client/middleware.ts`: redirect to `/login` when the `vr_session` cookie is missing (except `/login` and static assets).
- [ ] SH4. `components/LoginForm.tsx` and `app/login/page.tsx`, routing to `homeFor(role)` on success.
- [ ] SH5. `components/RequireRole.tsx`.
- [ ] SH6. `hooks/useEventStream.ts`.
- [ ] SH7. `components/AppLayout.tsx`: header, logout, live-status dot. A separate full-screen layout for `/kiosk` (no header).
- [ ] SH8. Shared UI primitives in `client/src/components/ui/`: Button, Input, Select, Dialog, Badge, Table, Alert. Tailwind and accessible.

## Done when
- `npx vitest run src/modules/shell` is green.
- Logging in as each role lands on the right home page, and an expired cookie sends you to `/login`.
