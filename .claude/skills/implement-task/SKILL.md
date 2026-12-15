---
name: implement-task
description: Implement one task from changes/F-<n>/tasks.md test first, until every check passes. Use for each build task of an approved change.
---

<!-- Generated from .factory/ by `npm run factory:gen`. Do not edit. -->

# Implement a task

1. Read the task in `changes/F-<n>/tasks.md`, the delta requirements it names, and the module's spec, code and tests.
2. Write the failing test, titled with the requirement ID (`R12 …`). Run `npm run test:unit -w @vr/server -- src/modules/<m>` (or the client equivalent) and confirm it fails for the right reason.
3. Implement. Request and response shapes go in `shared/src/api.ts`.
4. Run `npm test`, `npm run lint`, `npm run typecheck`; `npm run test:db` if a repository or transaction changed. Fix until all pass.
5. Tick the task. Commit as one logical change (see the git rules). Do not push or branch unless asked.
6. Have the reviewer role, with a fresh context, review the diff. Use the security role too if the change touches auth, verification, audit, notifications or personal data.
