---
name: security
description: Personal data and secrets
---
# Personal data and secrets

- Candidates' names, phones and emails are personal data. Never put them in notifications, logs, test fixtures copied from real data, or docs.
- Secrets come from environment variables listed in `server/.env.example`. Never hard-code or log them.
- A new dependency or external service needs an ADR (`docs/adr/`): the system must run on-prem with no cloud dependency at runtime (`docs/product/NFR.md`).
