# Operations

How the system is deployed, run and recovered. Owner: DevOps / SRE.

| File | Holds |
|---|---|
| [`environments.md`](environments.md) | Each environment, how it is deployed, who can reach it |
| `slo.md` | Availability and latency targets (none agreed yet; see `NFR.md`) |
| `release.md` | How a change reaches production (to write with the CI/CD pipeline) |
| [`runbooks/`](runbooks/) | One file per incident type: symptom, impact, steps, how to confirm recovery |

Infrastructure files stay where the tools expect them for now: `docker-compose.yml`, `*/Dockerfile`, `proxy/nginx.conf`. They move to `infra/` once Compose can be run to prove the move.
