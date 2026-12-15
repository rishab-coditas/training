# settings: requirements

## Purpose
Keeps every tunable business parameter in one place, editable by ADMIN without a redeploy. These are the levers we agreed to tune during the 2-week pilot.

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
| `googleSheets` | `{ enabled: false, spreadsheetId: null, range: null, syncIntervalMinutes: 15 }` | if enabled, spreadsheetId and range are required; `syncIntervalMinutes` integer 1–1440 |
| `watchedFolder` | `{ enabled: false, path: null }` | if enabled, path is required |

## Functional requirements
- **R1 `getAll()`** returns the defaults deep-merged with the stored values. Stored keys that aren't recognised are ignored.
- **R2 `get(key)`** returns one merged value. _Untested: no test calls get(key)._
- **R3 `update(patch, actor)`:**
  - Validates the **merged result**, so cross-field rules like `minOtherVisitorCards ≤ otherVisitorBuffer` hold. Throws `SettingsValidationError` with field paths.
  - A key that isn't a known setting is refused (422). Nested objects accept no extra keys.
  - Writes only the changed keys.
  - Writes one audit entry `SETTINGS_UPDATED` with `{ key, from, to }` per changed key.
  - Emits a `settings.changed` event so cached copies refresh.
- **R4 `on('settings.changed', fn)`:** subscribe to changes. Used by `jobs` to re-register schedules. The service wraps a small Node `EventEmitter` passed in as `events`. _Untested: no test subscribes with on()._
- **R5 `toAllocationSettings(all)`** maps to the `AllocationSettings` shape used by `allocation`.
- **R6 Endpoints:** _Untested: router has no HTTP test._
  - `GET /api/settings` (ADMIN, RECEPTION, TA: read). Returns every setting, including the sheet ID and folder path.
  - `PATCH /api/settings` (ADMIN only)
- **R7 Caching:** settings are cached in memory. `update` drops the cache itself before emitting `settings.changed`. Reads must not hit the database on every allocation call.

## Out of scope
History or rollback of settings. The audit log covers who changed what.

## Known gaps (spec not yet met)
- `Setting.updatedBy` is always stored as null. Who changed a setting is only in the audit log.
- A settings change isn't pushed to open screens: no `POOL_STATE_CHANGED` goes out, so reception sees a new `showUpRate` on its next 60 s poll. The admin "Done when" (counter updates within 2 s) is not met.
