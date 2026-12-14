# settings: requirements

## Purpose
Keeps every tunable business parameter in one place, editable by ADMIN without a redeploy. These are the levers we agreed to tune during the 2-week pilot.

## Files to create
`settings.defaults.ts`, `settings.schema.ts` (zod), `settings.service.ts`, `settings.repository.ts`, `settings.routes.ts`

## Settings and defaults
| Key | Default | Validation |
|---|---|---|
| `otherVisitorBuffer` | 6 | integer, 0 ≤ x < active card count |
| `minOtherVisitorCards` | 3 | integer, 0 ≤ x ≤ `otherVisitorBuffer` |
| `holdBackWindowMinutes` | 60 | integer 0–240 |
| `showUpRate` | 0.85 | 0–1 |
| `noShowReleaseMinutes` | 30 | integer 5–180 |
| `rejectReturnMinutes` | 15 | integer 1–120 |
| `passRates` | `{ LVL1: 0.4, LVL2: 0.5, MANAGERIAL: 0.7 }` | each 0–1 |
| `timeInsideIfLeavingAfterHours` | `{ LVL1: 1.75, LVL2: 3.5, MANAGERIAL: 5.25, HR: 6.5 }` | > 0, strictly increasing in round order |
| `maxStayMinutes` | `{ CANDIDATE: 420, VENDOR: 30, OTHER: 60 }` | integer > 0 |
| `officeHours` | `{ start: '09:00', end: '19:00' }` | HH:mm, start < end |
| `bookingCapMode` | `'WARN'` | `WARN` or `BLOCK` |
| `retentionDays` | 90 | integer 7–3650 |
| `timezone` | `'Asia/Kolkata'` | valid IANA zone |
| `googleSheets` | `{ enabled: false, spreadsheetId: null, range: null, syncIntervalMinutes: 15 }` | if enabled, spreadsheetId and range are required |
| `watchedFolder` | `{ enabled: false, path: null }` | if enabled, path is required |

## Functional requirements
- **R1 `getAll()`** returns the defaults deep-merged with the stored values. Stored keys that aren't recognised are ignored.
- **R2 `get(key)`** returns one merged value.
- **R3 `update(patch, actor)`:**
  - Validates the **merged result**, so cross-field rules like `minOtherVisitorCards ≤ otherVisitorBuffer` hold. Throws `SettingsValidationError` with field paths.
  - Writes only the changed keys.
  - Writes one audit entry `SETTINGS_UPDATED` with `{ key, from, to }` per changed key.
  - Emits a `settings.changed` event so cached copies refresh.
- **R3b `on('settings.changed', fn)`:** subscribe to changes. Used by `jobs` to re-register schedules. The service wraps a small Node `EventEmitter` passed in as `events`.
- **R4 `toAllocationSettings(all)`** maps to the `AllocationSettings` shape used by `allocation`.
- **R5 Endpoints:**
  - `GET /api/settings` (ADMIN, RECEPTION, TA: read)
  - `PATCH /api/settings` (ADMIN only)
- **R6 Caching:** settings are cached in memory and dropped on `settings.changed`. Reads must not hit the database on every allocation call.

## Out of scope
History or rollback of settings. The audit log covers who changed what.
