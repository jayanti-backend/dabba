# Dabba — Architecture (Phase 1 research + Phase 2 modules)

## ADRs

**ADR-01 Modular monolith API, four SPA clients.** One Fastify API (TypeScript) with strict module boundaries; four Vite+React apps. Reason: one source of business logic (capacity, ledger) across four interfaces; a 3-person ops team does not need microservices; modules can be extracted later.

**ADR-02 PostgreSQL; PGlite for dev/test.** Production: Postgres 16 via `DATABASE_URL` (`pg` pool). Dev + tests: `@electric-sql/pglite` (real Postgres compiled to WASM, in-process) — zero install, same SQL. Thin `Db` interface (`query`, `tx`) hides the driver. Raw parameterised SQL, no ORM.

**ADR-03 Capacity integrity in the database.** Table `cook_day_capacity(cook_id, date, max_meals, allocated)` with `CHECK (allocated <= max_meals)`. Allocation = single conditional statement `UPDATE … SET allocated = allocated + $n WHERE … AND allocated + $n <= max_meals RETURNING`; zero rows = no capacity. Release = decrement. Lowering `max_meals` below `allocated` is rejected. Correct under any concurrency without app locks. Reallocation and subscription both use the same `capacity.reserve()`.

**ADR-04 Money = integer paise; append-only double-entry ledger.** `ledger_transactions` + `ledger_entries(account, amount_paise signed)`; every transaction sums to zero (enforced in code + deferred constraint trigger). DB triggers reject UPDATE/DELETE on ledger tables. Corrections = reversal transactions. Idempotency key unique per transaction.

Accounts: `customer:{id}:prepaid` (liability), `customer:{id}:credit` (liability), `cook:{id}:payable` (liability), `platform:commission` (revenue), `platform:trial_expense`, `platform:compensation_expense`, `platform:replacement_subsidy`, `platform:referral_expense`, `platform:rider_fault_expense`, `gateway:clearing` (asset), `bank:payouts` (asset).

**ADR-05 "Pay only for what you get" = charge on delivery.** Advance payment credits `customer:prepaid`. Only a DELIVERED meal moves money: prepaid → cook payable (price − commission) + platform commission. Skips, unfulfilled, failed deliveries never post a charge. No rule needed for "adjusting" advances — the balance simply remains (Q4 decides refund vs credit at period end).

**ADR-06 Policies as versioned data.** `policies(key, value jsonb, version, effective_from, open_question)`. All ambiguous rules (open-questions.md) read via `policy.get(key, at)`. Admin edits create new versions (audited).

**ADR-07 Auth: phone OTP → JWT (15 min access) + role claim.** Dev OTP provider logs code (fixed `123456` only when `NODE_ENV=test|development`). RBAC guard per route + ownership checks in services. Admin scopes `ops`, `finance`. Rate-limit OTP and login.

**ADR-08 Rider offline: outbox + idempotent action API.** Rider PWA caches route in IndexedDB; every action has client UUID `action_id`, `occurred_at`, `base_version`. `POST /rider/sync` applies batch; server stores processed `action_id`s (dedupe); state machine guards transitions; conflict (order reassigned/cancelled) returns `conflict` status shown to rider. UI shows per-item Pending / Synced / Conflict badge.

**ADR-09 Jobs.** In-process scheduler (node-cron style, simple interval loop) for: order generation (at cutoff), SLA monitors, container overdue, weekly payout, daily report. Each job idempotent (keyed by business date). Also triggerable via admin endpoints (used in tests/demo).

**ADR-10 Notifications.** `notifications` table (in-app inbox per user) + `alerts` table for ops (severity, type, entity, status open/ack/resolved). Channel adapters (SMS/WhatsApp/push) behind interface; MVP = in-app + console adapter.

**ADR-11 Audit.** `audit_log(actor_id, actor_role, action, entity, entity_id, before, after, at)` written in same transaction as the change.

**ADR-12 Time.** Business dates `date` in Asia/Kolkata; timestamps `timestamptz`. Injectable `clock` for tests.

**ADR-13 Fair ranking.** Bayesian average rating `(C·m + Σr)/(m + n)` with prior C=4.0, m=10 + reliability (fulfilled/assigned, prior 0.95) + proximity + headroom + new-cook boost. Weights in policy (Q20). Used for discovery ordering and replacement selection. Hard filters (allergen, Jain, area, capacity) never weighted.

**ADR-14 DevOps baseline.** Env config validated with zod at boot (fail fast, no default secrets in prod). Forward-only SQL migrations with checksum + advisory lock, run as release step. Multi-stage non-root Docker images (API + nginx SPAs), docker-compose for full local stack with Postgres. GitHub Actions: typecheck, lint, tests (PGlite + real Postgres service), build, audit, secret scan, image build; staging on main, manual prod gate. Jobs guarded by Postgres advisory lock (single run across replicas). pino JSON logs with PII redaction, `/healthz` + `/readyz`. Spec: `docs/specs/devops.md`.

## Stack

- Node 24, pnpm workspaces, TypeScript strict.
- API: Fastify 5, zod, `@fastify/jwt`, `@fastify/rate-limit`, `@fastify/cors`, PGlite / pg, vitest.
- Web: Vite 6 + React 19 + React Router, CSS variables design tokens (no CSS framework), vitest + Testing Library. Rider: service worker + IndexedDB (`idb-keyval`-free, small hand-written wrapper).
- Shared: `packages/shared` (zod schemas, enums, money helpers), `packages/ui` (tokens + components), `packages/api-client` (typed fetch client).

## Modules (backend `apps/api/src/modules/*`)

| Module | Responsibility | Depends on |
|--------|----------------|------------|
| `core` (not a module: `src/core`) | db, migrations runner, clock, errors, auth plugin, RBAC, audit, policy, ids | — |
| `identity` | OTP login, users, roles, profiles, addresses, device fingerprint | core |
| `cooks` | cook onboarding, kitchen, service area, verification, availability/unavailability | identity |
| `menus` | weekly menus, items, dietary tags, allergens, prices, plans | cooks |
| `capacity` | per-date capacity, reserve/release (ADR-03), utilisation | cooks |
| `discovery` | nearby search, filters, fair ranking (ADR-13) | cooks, menus, capacity, ratings |
| `subscriptions` | subscribe, seats (shared), preferences, pause/resume, skip, address override, cutoffs, trial, renewal | menus, capacity, ledger, growth |
| `orders` | daily meal order generation, cook order board, prep status, order state machine | subscriptions, capacity |
| `fulfilment` | unavailability impact, replacement search & allocation, escalation | orders, capacity, discovery, notifications |
| `delivery` | riders, routes, pickups, drops, proof, offline sync (ADR-08) | orders |
| `containers` | steel box movements, missing detection | delivery |
| `ledger` | accounts, postings, payments (gateway adapter), charges on delivery, refunds, credits, payouts, reports, reconciliation | core, orders (read-only: `get`, `listForReconciliation`) |
| `growth` | free trial eligibility/abuse, referrals, rewards | identity, ledger |
| `support` | ratings, complaints, attribution, compensation | orders, delivery, ledger |
| `notifications` | inbox, ops alerts, channel adapters | core |
| `ops` | dashboard aggregation, exception queue, admin management endpoints, policy admin, jobs trigger | all |

Rule: modules call each other only via their `service.ts` exports; never import another module's SQL or tables directly. Each module: `routes.ts`, `service.ts`, `schema.ts` (zod), `sql/NNN_name.sql` migration, `*.test.ts`.

## Order state machine

`SCHEDULED → CONFIRMED (at cutoff, capacity held) → PREPARING → READY → PICKED_UP → DELIVERED`
Side exits: `SKIPPED` (customer, before late cutoff), `REALLOCATING` → `CONFIRMED` (new cook) | `UNFULFILLED` (escalated, never charged), `DELIVERY_FAILED` (reason, not charged unless policy says customer-fault — Q), `CANCELLED` (ops).
Only `DELIVERED` posts a charge.

## Folder structure

```
/
├─ CLAUDE.md  plan.md  task.md  design.html  open-questions.md
├─ conversations/                 session logs/decisions
├─ docs/
│  ├─ discovery/                  transcript
│  ├─ requirements.md  architecture.md
│  ├─ specs/<module>.md           Phase 3
│  ├─ tests/<module>.md           Phase 4
│  └─ reviews/                    review reports
├─ apps/
│  ├─ api/  src/{core,modules/<m>,jobs,app.ts,server.ts,seed.ts}
│  ├─ customer/  cook/  rider/  admin/      Vite React apps
└─ packages/
   ├─ shared/  ui/  api-client/
```
