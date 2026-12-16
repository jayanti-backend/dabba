# Dabba — Implementation Plan (Phase 6)

Inputs: `docs/requirements.md`, `docs/architecture.md` (ADR-01..14), `docs/contracts.md` (canonical service signatures, table ownership, events), `docs/specs/*`, `docs/tests/*`, `design.html`, `open-questions.md`. Tasks: `task.md`.

## Architecture summary
- pnpm monorepo. `apps/api` Fastify modular monolith (16 modules + core). `apps/{customer,cook,rider,admin}` Vite + React SPAs. `packages/{shared,ui,api-client}`.
- Postgres (prod) / PGlite (dev, test). Raw SQL, forward-only migrations per module, ordered by manifest.
- Integrity guarantees in DB: capacity CHECK + conditional UPDATE; ledger immutability triggers + zero-sum check; unique idempotency keys; sync `action_id` dedupe.
- Ambiguous rules → `policies` table (versioned) seeded with placeholder defaults from open-questions.md.
- DevOps: zod env config, migrations CLI with advisory lock, job runner with advisory lock + `job_runs`, pino redaction, health/ready, Dockerfiles, compose, GitHub Actions CI/CD.

## Milestones

| M | Name | Contents | Exit criteria |
|---|------|----------|---------------|
| M0 | Foundation | Workspace, core (db, migrate, config, logger, errors, auth/RBAC, audit, policy, clock, events, jobs), test harness, seed skeleton, UI tokens + 4 app shells, CI + Docker | `pnpm test` green; `pnpm -F api dev` serves `/healthz`; 4 apps build |
| M1 | Supply side | identity, notifications, cooks, menus, capacity, ledger core (post/reverse/balances/payments/gateway mock) | P0 tests for these modules green; capacity concurrency test green |
| M2 | Demand side | discovery, growth, subscriptions, orders (generation, state machine, cook board), ledger charge-on-delivery | Subscribe→orders→deliver→charge E2E (API) green |
| M3 | Operations | delivery + offline sync, containers, fulfilment (reallocation/escalation), support (ratings, complaints, attribution, compensation), ledger payouts/reports/reconciliation, ops (dashboard, exceptions, policy admin, SLA monitors, job triggers) | Cook-unavailable → reallocate/escalate E2E; offline sync replay E2E; reconciliation clean on seeded month |
| M4 | Clients | Customer, Cook, Rider (PWA offline outbox), Admin apps against real API via `api-client` | Each app's P0 tests green; manual journey runs against seeded API |
| M5 | Hardening & release | Specialist review (6 leads), UX + Code + Security review, fixes, seed demo data, runbooks | Review reports in `docs/reviews/`; all P0 green; release tag |

## Parallelisation (dependency waves)

```
M0  [F-BE core] ──┬──> M1 [identity] [notifications] [cooks+menus] [capacity] [ledger-core]
    [F-FE shells]─┤
    [F-DEVOPS]    │    M2 [discovery] [growth] [subscriptions] ──> [orders + charge-on-delivery]
                  │    M3 [delivery+sync] [containers] [fulfilment] [support] [ledger-payouts/recon] ──> [ops]
                  └──> M4 [customer] [cook] [rider] [admin]   (start after M1; integrate after M3)
                       M5 reviews → fixes → release
```
- One agent per task; parallel tasks run in isolated git worktrees on branches `task/<ID>`; orchestrator merges to `main` after tests + critique.
- Collision avoidance: M0 creates every module folder, migration slot (`apps/api/src/modules/<m>/sql/001_*.sql`), manifest entry and route registration line up front, so parallel agents only touch their own module folder (+ their own test files).
- Cross-module calls coded against `docs/contracts.md`; when a dependency isn't merged yet, the agent uses the contract and the integration test runs after merge.

## Quality gates per task
1. Unit/integration tests for the task's P0 cases (from `docs/tests/<module>.md`) pass; full `pnpm test` passes after merge.
2. Commit on task branch → merge to main (no remote: push pending, see open item).
3. Independent Critique agent vs spec + ACs → findings.
4. Orchestrator verification (re-run tests, spot-read critical code).
5. Fixes in separate commits; max 5 correction rounds, then manual approval (Part 3 §6).

## Review schedule
- After design.html: Security + UI review (`docs/reviews/design-security.md`, `design-ui.md`) — critical findings fixed before M1.
- After M3 and after M4: six specialist reviews of end-to-end flow (BA, PM, BE lead, FE lead, QA lead, DevOps lead).
- After M4: UX review + Code review. Before release: Security review #2.

## Risks
| Risk | Mitigation |
|------|-----------|
| Interface drift between parallel modules | `docs/contracts.md` canonical; critique checks contract conformance |
| Merge conflicts | Pre-created stubs; module-owned folders; orchestrator merges sequentially |
| PGlite vs Postgres divergence | CI job on real Postgres; avoid extensions beyond pgcrypto-equivalents (`gen_random_uuid` is core in PG13+) |
| Time budget | P0 tests mandatory, others best effort; UI polish after flows work |
| Business rules unknown | Policy table, defaults flagged with Q-IDs; admin can change without deploy |

## Open items
- No git remote: commits local; push + CI execution pending a remote URL.
- Q1–Q21, LQ, SQ, DQ in open-questions.md need stakeholder answers; none block MVP.
