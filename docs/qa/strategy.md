# Test strategy

| Layer | Tool | Proves | Command | State |
|---|---|---|---|---|
| Pure engine | Vitest | Allocation rules; 100% coverage and a 5 ms speed limit are enforced | `npm test` | In place |
| Service | Vitest with fake repositories, injected clock | Business rules per module | `npm test` | In place |
| HTTP | supertest against `createApp` | Routes, roles, error contract | `npm test` | Partial: many routers untested (see `_Untested_` notes) |
| Client component | Vitest, jsdom, React Testing Library | Screens and their states | `npm test` | In place |
| Database | Vitest against a real Postgres `*_test` database | Indexes, transactions, the candidate flow end to end | `npm run test:db` | In place |
| Traceability | `scripts/check-trace.mjs` | Every requirement is named by a test or says why not | `npm run lint` | In place |
| End to end | Playwright | User journeys in a browser against the running stack, tagged `@PR-<n>` | — | Not started |
| Manual | People | Real tablet, scanner, TA sheet | Recorded in `docs/VERIFICATION.md` | Mostly not done |

Playwright, not Selenium: the repo is TypeScript and Next.js, and one browser framework is enough.
