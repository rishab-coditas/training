# F-<nnn>: tasks

Each task is one reviewable unit. Tick it when the git rule says it is done.

- [ ] **F<nnn>.1** <task>. Covers R<n>. Test first: `<test title>`. Depends on: none.
- [ ] **F<nnn>.2** <task>. Covers R<n>. Test first: `<test title>`. Depends on: F<nnn>.1.

## Done when
- Every delta requirement is named by a test (`npm run lint`).
- Every PR-<n> has an e2e journey tagged `@PR-<n>`, or the test plan says why not.
- Manual checks are recorded in `docs/VERIFICATION.md`.
