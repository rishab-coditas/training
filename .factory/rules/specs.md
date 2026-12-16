---
name: specs
description: Spec-driven rules every change must follow
---
# Specs and tests

Follow the **Spec rules** in `README.md`. In short:

- Behaviour changes update the module's `spec/requirements.md` in the same commit. A change still being built writes its spec changes to `changes/F-<n>/architect/delta/<module>.md` instead.
- Write the test first, titled with the requirement ID (`R4 …`). A requirement with no test says why: `_Untested: <reason>._`.
- Something the spec asks for that the code doesn't do goes under **Known gaps**. Never rewrite a spec to match a bug.
- Request bodies are defined once, in `shared/src/api.ts`.
- IDs are never reused or lettered. Business `BR-n`, product `PR-n`, non-functional `NFR-n`, decisions `ADR-nnn`, changes `F-nnn`, module requirements `R<n>`.
