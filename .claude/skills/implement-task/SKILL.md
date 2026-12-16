---
name: implement-task
description: Implement one task from changes/F-<n>/dev/tasks.md test first, until every check passes. Use for each build task of an approved change.
---

<!-- Generated from .factory/ by `npm run factory:gen`. Do not edit. -->

# Implement a task

1. `npm run factory:tasks -- F-<n>` and pick a ready task. The change must be in `building` (`npm run factory:status -- F-<n>`); if it isn't, stop: a gate is still open.
2. Read the task in `dev/tasks.md`, the delta requirements it names in `architect/delta/`, `architect/design.md`, and the module's spec, code and tests.
3. Write the failing test, titled with the requirement ID (`R12 …`). Run `npm run test:unit -w @vr/server -- src/modules/<m>` (or the client equivalent) and confirm it fails for the right reason.
4. Implement. Request and response shapes go in `shared/src/api.ts`.
5. Run `npm test`, `npm run lint`, `npm run typecheck`; `npm run test:db` if a repository or transaction changed. Fix until all pass.
6. Have the reviewer role, with a fresh context, review the diff against the task, the design and the delta. Use the security role too if the change touches auth, verification, audit, notifications or personal data.
7. Commit, push and tick the task when and how the git rule says: branch, message form, and whether the review comes before the commit. Run `npm run factory:commit-check` before any push.
