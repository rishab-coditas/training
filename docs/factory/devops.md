# DevOps setup

Session 5 of setup ([questions](setup-questions.md#del-delivery)) asks where each part runs, how infrastructure is built, how CI reaches it and how releases go out; SEC-4 asks how CI logs in to the cloud. The answers become the DevOps role's steps (`.claude/agents/devops.md`, `role-devops` for other tools), and `npm run factory:validate` rejects combinations that cannot work. The deploy pipeline and `infra/` skeleton are generated later (roadmap step 9); until then the answers steer the agent and the checks.

## Do we need Terraform?

Decide by what has to be created through an API and how many copies of it exist.

| Situation | Infrastructure as code | Why |
|---|---|---|
| One VM someone hands you, Compose on it | **None.** The Compose file is the infrastructure code | Nothing is provisioned through an API; Terraform would manage one resource that never changes |
| One cloud, a few resources (a container service, a database, a bucket), one or two environments | Cloud-native: **CloudFormation or AWS CDK** on AWS (CDK in TypeScript suits this stack), **Bicep** on Azure; or Terraform | Fewer moving parts; the provider's own tool knows every service on day one |
| Several environments that must match, or several clouds, or a cluster plus a managed database | **Terraform or OpenTofu** (Pulumi if the team prefers writing TypeScript) | One tool and one state per environment; modules keep dev, staging and production alike |
| Kubernetes | Terraform for the cluster and managed services; **Helm or Kustomize** (DEL-11) for what runs on it | Provisioning and packaging are different jobs |

For a factory, one rule matters more than the tool: infrastructure must be code, so an agent's change shows up as a reviewable plan in the pull request, and applying it to production happens at the production gate. Changes made by hand in a console leave no record and cannot be reviewed.

**This repository needs no Terraform.** Production is one on-prem VM on the office LAN with no cloud dependency ([ADR-006](../adr/ADR-006-compose-on-prem-vm.md), NFR-1); `docker-compose.yml` is its infrastructure code. That changes only if ADR-006 is superseded, for example by a move to a cloud or a second host.

## Front end: CDN or container

A CDN (CloudFront, Front Door, Cloud CDN) only caches and serves files; a container service (ECS, Container Apps, Cloud Run) runs a server.

- A **static export** (plain files) can live in a bucket behind a CDN: S3 + CloudFront, for example.
- A **server-rendered** app needs a running server: a container behind the CDN, ECS behind CloudFront for example, or a front-end PaaS.
- This repository builds Next.js with `output: 'standalone'`, a server, so `factory:validate` rejects "static files on a CDN" for it. Here the front end runs behind the same proxy as the API.

## The questions and what reads them

| ID | Asks | Read by |
|---|---|---|
| DEL-1 | CI provider | Role; validate (must run on the ENG-1 host) |
| DEL-3 | Where the back end runs | Role; validate (runner reach) |
| DEL-4 | Infrastructure as code | Role (change infra only through it); validate (tool matches the cloud) |
| DEL-7 | Secrets manager | Role |
| DEL-8 | Cloud providers | Role; validate (on-prem conflicts, provider matches) |
| DEL-9 | Where the front end runs | Role; validate (static CDN vs a server build) |
| DEL-10 | Managed cloud services | Role (anything else needs an ADR); validate (none on-prem) |
| DEL-11 | Packaging: Compose, Helm, Kustomize | Role |
| DEL-12 | Where CI jobs run | Role; validate (hosted runners can't reach an on-prem LAN) |
| DEL-13 | Container registry | Role; validate (registry matches the cloud) |
| DEL-14 | Release strategy | Role (`devops/release.md` follows it); validate note on one VM |
| SEC-4 | How CI logs in to the cloud | Role; validate note on long-lived keys |

`npm run factory:scan` detects what files prove: the CI provider, Terraform or CDK or Bicep, Compose or Helm, front-end PaaS config, cloud SDKs, runner labels, image registries and cloud login steps. It never claims "on-prem" from the absence of cloud files.

## This repository

Detected: GitHub Actions, Compose packaging, the front end behind the same proxy as the API, hosted runners (`ubuntu-latest`), images built on the host, pino logs. Once DevOps confirms "on-prem VM", validate reports a real gap: **hosted runners cannot reach the LAN-only VM, so deploy jobs need a self-hosted runner** (roadmap step 9).

Left out for now: cost tags and budgets, DNS and certificates, backups. Nothing provisions resources yet, so nothing would read the answers.
