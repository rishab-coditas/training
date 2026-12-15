# Product

Why the system exists and what it must do. Owner: product / BA. Approve before design starts (see [`docs/FACTORY.md`](../FACTORY.md)).

| File | IDs | Holds |
|---|---|---|
| [`BRD.md`](BRD.md) | `BR-<n>` | Business problem, who it is for, how success is measured |
| `PRD.md` | `PR-<n>` | User capabilities with Given/When/Then acceptance criteria. Created by the first feature that goes through `changes/`; behaviour built before that is defined by the module specs. |
| [`NFR.md`](NFR.md) | `NFR-<n>` | Constraints on every module: hosting, privacy, availability, accessibility |
| [`OPEN-ASSUMPTIONS.md`](OPEN-ASSUMPTIONS.md) | `ASM-<n>` | Numbers still to confirm with the business |

Rules: IDs are never reused. A `PR-n` names the `BR-n` it serves; a module requirement `R<n>` names the `PR-n` it implements. The functional detail lives only in module specs (`*/src/modules/<m>/spec/requirements.md`); there is no separate FRD.
