# shell (client): requirements

## Purpose
The shared base of the Next.js app: login, session, role-based routing, the API client, the live-event hook and the layout. Every other client module builds on it.

**Rule:** Next is UI only. There's no business logic in Next route handlers or server actions. Everything goes to Express under `/api` (same origin through nginx, so the httpOnly cookie works with no CORS).

## Files to create
```
client/src/modules/shell/
  api-client.ts            createApiClient, ApiError
  session.ts               homeFor(role), getSession (server component helper → GET /api/auth/me)
  hooks/useEventStream.ts  SSE subscription with reconnect
  components/LoginForm.tsx
  components/RequireRole.tsx
  components/AppLayout.tsx header: user name, role, logout; live connection dot
client/src/app/login/page.tsx, client/src/app/layout.tsx, client/middleware.ts (redirect to /login without cookie)
```

## Functional requirements
- **R1 `createApiClient({ baseUrl, fetchImpl, onUnauthorized })`** → `{ get, post, patch, upload }`:
  - Always sends `credentials: 'include'` and JSON headers (except `upload`, which sends multipart).
  - On 2xx, returns the parsed JSON (or `null` for 204).
  - On a non-2xx response, throws `ApiError { status, code, message, fields? }` built from the body `{ error: { code, message, fields } }`.
  - On 401, calls `onUnauthorized()` once (it redirects to `/login`) and still throws.
  - A network failure throws `ApiError { status: 0, code: 'NETWORK' }`.
- **R2 `homeFor(role)`:**

  | role | page |
  |---|---|
  | KIOSK | `/kiosk` |
  | RECEPTION | `/reception` |
  | TA | `/ta` |
  | INTERVIEWER | `/ta/rounds` |
  | ADMIN | `/admin` |

- **R3 `LoginForm`:**
  - Fields: email and password. Both are required, and submit stays disabled until both are filled.
  - Shows "Signing in…" and is disabled while the request is in flight.
  - Shows the server's message on failure (for example "Invalid email or password", "Account locked, try again in 15 minutes").
  - On success, calls `onSuccess(user)`. The page then routes to `homeFor(user.role)`.
- **R4 `RequireRole({ roles, session, children })`:**
  - No session → calls `redirect('/login')`.
  - Role not allowed (ADMIN is always allowed) → shows "You don't have access to this page".
  - Otherwise renders the children.
- **R5 `useEventStream(url, handlers)`:**
  - Opens an `EventSource` and calls `handlers[event.type](data)` with the parsed JSON.
  - Exposes `status: 'connecting' | 'open' | 'reconnecting'`.
  - Closes on unmount.
  - Browsers reconnect automatically. The hook sets `reconnecting` on `error` and back to `open` on `open`.
- **R6 Accessibility:** every form control has a label. Focus moves to the first error on a failed submit. The kiosk and reception layouts use 18 px or larger base type.

## Non-functional
- Next.js App Router with TypeScript. Styling: Tailwind CSS. No component library is required, though shadcn/ui can be added in phase 0 if wanted.
- No personal data in `localStorage` or `sessionStorage`.
