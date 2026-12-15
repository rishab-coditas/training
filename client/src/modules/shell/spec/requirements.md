# shell (client): requirements

## Purpose
The shared base of the Next.js app: login, session, role-based routing, the API client, the live-event hook and the layout. Every other client module builds on it.

**Rule:** Next is UI only. There's no business logic in Next route handlers or server actions. Everything goes to Express under `/api` (same origin through nginx, so the httpOnly cookie works with no CORS).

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
  - Shows the server's message on failure (for example "Invalid email or password", "Account locked, try again in 15 minutes"), or "Cannot reach the server" on a network failure. The login page uses its own API client with no `onUnauthorized`, so a 401 shows its message instead of reloading.
  - On success, calls `onSuccess(user)`. The page then routes to `homeFor(user.role)`.
- **R4 `RequireRole({ roles, session, children })`:**
  - No session → calls `redirect('/login')`.
  - Role not allowed (ADMIN is always allowed) → shows "You don't have access to this page" with a link to the user's home page.
  - Otherwise renders the children.
- **R5 `useEventStream(url, handlers)`:**
  - Opens an `EventSource` and calls `handlers[event.type](data)` with the parsed JSON.
  - Exposes `status: 'connecting' | 'open' | 'reconnecting'`.
  - Closes on unmount.
  - A `null` URL opens nothing. If the browser gives up (`readyState` CLOSED), the hook opens a new stream after 5 s.
  - Browsers reconnect automatically. The hook sets `reconnecting` on `error` and back to `open` on `open`.
- **R6 Accessibility:** every form control has a label. Focus moves to the first error (on the login form, the error alert) on a failed submit. The kiosk and reception layouts use 18 px or larger base type. _Untested: no test checks the focus move or the base type size; labels are checked only on LoginForm._
- **R7 Route guard (`src/proxy.ts`, Next 16's renamed middleware):** any page except `/login`, `/api/*`, `/_next/*` and files with an extension redirects to `/login` when the `vr_session` cookie is missing. It checks only that the cookie exists; `RequireRole` and the API check that it is valid. _Untested: no test covers the proxy redirect._

## Non-functional
- Next.js App Router with TypeScript. Styling: Tailwind CSS. No component library is required, though shadcn/ui can be added in phase 0 if wanted.
- No personal data in `localStorage` or `sessionStorage`.

## Known gaps (spec not yet met)
- R5's reconnect-after-CLOSED, R6's focus move and R7's redirect have no tests.
