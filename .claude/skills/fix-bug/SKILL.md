---
name: fix-bug
description: Fix a bug through the bug lane, with no change folder - a failing test named after the broken requirement, then the fix. Use when behaviour does not match a spec.
---

<!-- Generated from .factory/ by `npm run factory:gen`. Do not edit. -->

# Fix a bug

1. Find the requirement the bug breaks: `grep -rn "R<n>" <module>/spec/requirements.md`. If no requirement covers it, it is a change, not a bug: use `start-change`. If the fix touches more than one module, a contract or a migration, open a bug-lane change with `start-change` instead.
2. If the bug is listed under **Known gaps**, the fix removes it from there.
3. Write a test titled with that requirement ID that reproduces the bug. Run it and see it fail.
4. Fix the code. Run `npm test`, `npm run lint`, `npm run typecheck`, and `npm run test:db` if relevant.
5. Commit the test and fix together; branch and push as the git rule says.
