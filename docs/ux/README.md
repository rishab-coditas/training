# UX

How each screen looks and behaves. Owner: UX. Approved together with the technical design (see [`docs/FACTORY.md`](../FACTORY.md)).

| Folder | Holds |
|---|---|
| `research/` | Interview notes, observations at reception and the kiosk. No names or contact details. |
| `flows/` | One file per user journey: steps, screens, decision points. Names the `PR-<n>` it serves. |
| `wireframes/` | Images or Figma links, one per screen. |
| `design-system/` | `tokens.md` (colours, type, spacing; the source for `client/src/app/globals.css`), `components/<name>.md`, `copy.md` (wording shown to staff and visitors). |

Every screen spec lists its **empty, loading, error and denied** states. The client module spec turns these into `R<n>` requirements, and the component tests name them.

Nothing has been written here yet: the current screens were built from the module specs. New screens start here.
