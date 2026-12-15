# F-<nnn>: tasks

Each task is one pull request. Tick it when merged.

- [ ] **F<nnn>.1** <task>. Covers R<n>. Test first: `<test title>`. Depends on: none.
- [ ] **F<nnn>.2** <task>. Covers R<n>. Test first: `<test title>`. Depends on: F<nnn>.1.

## Done when
- Every delta requirement is named by a test (`npm run lint`).
- Every PR-<n> has an e2e journey tagged `@PR-<n>`, or the test plan says why not.
- Manual checks are recorded in `docs/VERIFICATION.md`.
