# ADR-010: Playwright for end-to-end journeys

**Status:** Proposed

## Context
Each `PR-n` should be proven by an end-to-end journey tagged `@PR-n` (`docs/qa/README.md`). There is no browser test tool in the repository, so stage 8 (verify) stays manual and `qa/test.md` can only point at manual checks. A new dependency needs an ADR.

## Decision
To be decided by the tech lead with QA. Proposed: Playwright Test as a dev dependency in a new `e2e/` workspace, three journeys first, run by an `e2e.yml` workflow against the Compose stack.

## Alternatives considered
- **Selenium WebDriver.** Wider language support; slower, and it needs a driver per browser and more wait handling.
- **Cypress.** Good developer experience; one tab per test and weaker multi-origin support for the kiosk and admin screens together.

## Consequences
- Development and CI only: nothing ships in the product, so NFR-1 holds.
- Browser binaries download at install. An on-prem CI runner needs them cached or mirrored.
- Unblocks roadmap step 5 and e2e rows in `qa/test.md`.
