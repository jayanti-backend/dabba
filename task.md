# Dabba — Tasks

Status: `todo` · `wip` · `review` · `done` · `blocked`. Owner = agent role. Branch `task/<ID>` (worktree). Spec = `docs/specs/<module>.md`, cases = `docs/tests/<module>.md`, contracts = `docs/contracts.md`.
"P0" = every P0 case in the module's test file automated and green. Every task: `pnpm test` green after merge, critique agent pass, orchestrator verification.

## M0 Foundation

| ID | Task | Module | Deps | Acceptance criteria | Tests | Owner | Status |
|----|------|--------|------|---------------------|-------|-------|--------|
| T-001 | Root workspace: pnpm-workspace, tsconfig.base, eslint, prettier, vitest workspace, root scripts (`test`, `typecheck`, `lint`, `build`) | root | — | `pnpm i && pnpm typecheck` succeed on empty packages | smoke | Orchestrator | todo |
| T-002 | API core: config (zod env), logger (pino + redaction), db (PGlite/pg behind `Db`), migrate runner (manifest, checksum, advisory lock, `schema_migrations`), errors (`AppError`), auth (OTP-less JWT verify plugin, RBAC + scope guard), audit, policy (versioned, seeded from open-questions defaults), clock, events bus, locks, jobs runner (`job_runs`, advisory lock), `/healthz` `/readyz`, app.ts registering all 15 module stubs, test harness `createTestApp()` (fresh PGlite per file) + `TEST_PG_URL` real-PG helper | api/core | T-001 | DEV-AC config/migrate/jobs/health; module stubs registered; ledger + capacity guard SQL helpers available | devops.md P0 (config, migrate, lock, health, redaction) | BE Lead | todo |
| T-003 | `packages/shared` (enums, zod schemas shared with clients, paise/date helpers IST) + `packages/api-client` (typed fetch, auth token, error mapping, idempotency header) | shared | T-001 | Used by api + apps; money helpers never use floats | unit | BE Lead | todo |
| T-004 | `packages/ui` (tokens from ui-system.md, Button, Field, Chip, Banner, SyncBar, Card, Table, Tabs, Stepper, EmptyState, Skeleton) + 4 Vite app shells (router, OTP login screen, auth store, layout, i18n string table for cook) | ui/apps | T-001 | 4 apps `build` + render login; a11y lint passes | vitest + testing-library smoke | FE Lead | review |
| T-005 | DevOps: API Dockerfile, SPA Dockerfile + nginx conf (CSP, SPA fallback, SW no-cache), docker-compose + `.env.compose`, `.env.example`, `infra/db/roles.sql`, `.github/workflows/{ci,deploy,reseed-staging}.yml`, `.gitleaks.toml`, dependabot, `docs/runbooks/release.md` | devops | T-001 | Files per devops.md §5; CI yaml valid (actionlint if available); compose config validates | devops.md P0 (static checks) | DevOps Lead | todo |

## M1 Supply side

| ID | Task | Module | Deps | Acceptance criteria | Tests | Owner | Status |
|----|------|--------|------|---------------------|-------|-------|--------|
| T-101 | identity: OTP request/verify (rate limited, hashed codes, lockout), JWT access+refresh, users/roles/admin scopes, profiles, addresses, device fingerprint capture | identity | T-002 | identity.md ACs | identity P0 | BE agent | todo |
| T-102 | notifications: inbox, alerts with dedupe/count, ack/resolve/assign, type/severity mapping, console channel adapter | notifications | T-002 | notifications.md ACs | notifications P0 | BE agent | todo |
| T-103 | cooks: onboarding, kitchen, service area, verification workflow (ops), status history, unavailability periods (emits `cook.unavailable`) | cooks | T-101 | cooks.md ACs | cooks P0 | BE agent | todo |
| T-104 | menus: weekly menus, items, dietary tags, allergens, plans, price changes (Q16 lock) | menus | T-103 | menus.md ACs | menus P0 | BE agent | todo |
| T-105 | capacity: per-date capacity, reserve/release atomic, lower-max guard, utilisation, integrity check | capacity | T-103 | capacity.md ACs; never overbook | capacity P0 incl. real-PG concurrency (`TEST_PG_URL`) | BE agent | todo |
| T-106 | ledger core: accounts, post (zero-sum, idempotent), reverse, balances, immutability triggers, payments + MockGateway + webhook (HMAC, replay-safe), recordPayment, credits, moveCost, refunds (finance approval) | ledger | T-002 | ledger.md ACs for core | ledger P0 (core subset) | BE agent (finance) | todo |

## M2 Demand side

| ID | Task | Module | Deps | Acceptance criteria | Tests | Owner | Status |
|----|------|--------|------|---------------------|-------|-------|--------|
| T-201 | discovery: nearby search, hard filters, fair ranking (Bayesian, reliability, boost), no PII | discovery | T-104, T-105 | discovery.md ACs | discovery P0 | BE agent | todo |
| T-202 | growth: trial eligibility + abuse keys, referral codes, reward rules from policy, history | growth | T-101, T-106 | growth.md ACs | growth P0 | BE agent | todo |
| T-203 | subscriptions: subscribe+pay, seats, prefs, pause/resume/skip/address override with policy cutoffs, working-day calendar, renewal, cancel, price lock, capacity reservation | subscriptions | T-104, T-105, T-106, T-202 | subscriptions.md ACs | subscriptions P0 | BE agent | todo |
| T-204 | orders: generation job (idempotent per date), state machine, cook board, prep status, change visibility; ledger.chargeDeliveredMeal wired on DELIVERED only | orders, ledger | T-203 | orders.md ACs; ledger charge ACs | orders P0 + ledger charge P0 | BE agent | todo |

## M3 Operations

| ID | Task | Module | Deps | Acceptance criteria | Tests | Owner | Status |
|----|------|--------|------|---------------------|-------|-------|--------|
| T-301 | delivery: riders, routes, pickup/drop, proof, failures, timeline, offline `/rider/sync` (dedupe, conflict, skew) | delivery | T-204 | delivery.md ACs | delivery P0 | BE agent | todo |
| T-302 | containers: movements, balances, missing detection job | containers | T-301 | containers.md ACs | containers P0 | BE agent | todo |
| T-303 | fulfilment: unavailability impact, candidate search (hard filters + rank), atomic allocation, escalation, notifications, subsidy postings | fulfilment | T-201, T-204, T-102 | fulfilment.md ACs; never silently fulfilled | fulfilment P0 incl. real-PG concurrency | BE agent | todo |
| T-304 | support: ratings, complaints, attribution (pure fn), compensation postings, overrides | support | T-301, T-106 | support.md ACs | support P0 | BE agent | todo |
| T-305 | ledger finance ops: weekly payouts, statements, daily/monthly reports, reconciliation invariants → alerts | ledger | T-204, T-304 | ledger.md remaining ACs | ledger P0 (remaining) | BE agent (finance) | todo |
| T-306 | ops: dashboard, management endpoints, exception queue, reallocation trigger, SLA monitors, policy admin, audit query, job triggers | ops | T-301..T-305 | ops.md ACs | ops P0 | BE agent | todo |
| T-307 | Seed demo data + API end-to-end journeys (subscribe→deliver→charge; cook unavailable→reallocate/escalate; offline replay; complaint→compensation; month-end reconciliation clean) | api | T-306 | 5 E2E journeys green | e2e | QA Lead | todo |

## M4 Clients

| ID | Task | Module | Deps | Acceptance criteria | Tests | Owner | Status |
|----|------|--------|------|---------------------|-------|-------|--------|
| T-401 | Customer app (all screens in app-customer.md, design.html Customer tab) | app-customer | T-004, T-003, M2 API | app-customer.md ACs | app-customer P0 | FE agent | todo |
| T-402 | Cook app | app-cook | T-004, T-003, M1 API | app-cook.md ACs | app-cook P0 | FE agent | todo |
| T-403 | Rider PWA with IndexedDB outbox, SW, sync states | app-rider | T-004, T-003, T-301 | app-rider.md ACs | app-rider P0 (offline) | FE agent | todo |
| T-404 | Admin app | app-admin | T-004, T-003, T-306 | app-admin.md ACs | app-admin P0 | FE agent | todo |

## M5 Review & release

| ID | Task | Deps | Acceptance criteria | Owner | Status |
|----|------|------|---------------------|-------|--------|
| T-501 | Six specialist reviews of full flow (BA, PM, BE, FE, QA, DevOps) → `docs/reviews/specialist-*.md` | M4 | Findings triaged; ≤5 correction rounds | Specialists | todo |
| T-502 | UX review → `docs/reviews/ux.md` | M4 | Critical/High fixed | UX reviewer | todo |
| T-503 | Code review → `docs/reviews/code.md` | M4 | Critical/High fixed | Code reviewer | todo |
| T-504 | Security review #2 (pre-release) → `docs/reviews/security-release.md` | T-501..503 fixes | No open Critical/High | Security reviewer | todo |
| T-505 | Release: demo seed, README, CLAUDE.md update, tag `v0.1.0` | T-504 | All P0 green; docs current | Orchestrator | todo |

## Phase gates (done)
- [x] Phase 1 requirements/research · [x] Phase 2 modules/structure · [x] Phase 3 specs · [x] Phase 4 test cases · [x] Phase 5 design.html · [x] Phase 5 security+UI review fixes (security-addendum.md; design.html UI-01..21 fixed) · [x] Phase 6 plan.md / task.md
