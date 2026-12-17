# Agent: Spec+tests: notifications, ops

Source: `agent-a08a8bec2efa6ccac.jsonl`

## User · 2026-12-16 17:23:25

Business Analyst + QA for "Dabba" (home-cooked meal subscriptions; customer/cook/rider/admin apps). Root: "/Users/coditas/Documents/AI Engineer/session 4 " (trailing space — quote paths). Docs only, no code.

Read: docs/requirements.md (ADM-*), open-questions.md, docs/architecture.md, docs/specs/_TEMPLATE.md. Skim §5–§7 (API, service interface, events) of docs/specs/{orders,fulfilment,delivery,containers,ledger,support,subscriptions,cooks}.md so ops aggregates what exists.

Write four files, each immediately once drafted (one Write per file); keep moving:
1. docs/specs/notifications.md (~120-160 lines). Canonical interface (MUST use exactly):
   - notify(userId: string, n: { type: string; title: string; body: string; entityType?: string; entityId?: string }, tx?: Tx): Promise<void>
   - raiseAlert(a: { type: AlertType; severity: 'info'|'warning'|'critical'; entityType: string; entityId: string; message: string; details?: object; dedupeKey?: string }, tx?: Tx): Promise<{ alertId: string; created: boolean }>
   - ackAlert / resolveAlert(alertId, actorId, note?)
   AlertType: cook_unavailable, capacity_shortage, unassigned_orders, replacement_failed, delayed_pickup, delayed_delivery, failed_delivery, missing_containers, complaint, allergen_breach, financial_discrepancy. Dedupe: open alert with same dedupeKey → no new row (increment count). Inbox endpoints for every role (list, mark read). Channel adapter interface + console adapter.
2. docs/tests/notifications.md (~25 cases).
3. docs/specs/ops.md (~180-230 lines): dashboard aggregate endpoint (ADM-01 tiles, by service date), cook/customer/rider management endpoints (delegating to owning modules' services), route assignment, exception queue (alerts + UNFULFILLED/REALLOCATING orders + open complaints), trigger reallocation, SLA monitor jobs (delayed pickup/delivery from delivery timestamps vs policy windows Q12/Q8 late threshold), policy admin (versioned per ADR-06, audited, shows linked Q-ID), audit log query, job trigger endpoints (generate orders, run SLA monitor, payouts, reconciliation). Admin scopes: `ops` vs `finance` per endpoint.
4. docs/tests/ops.md (~30 cases incl. scope authz, audit written, dashboard counts correct).
Mark ~30% P0. Reply only: files written + list of external service functions ops depends on.

- `Bash` List docs and sizes

> **tool result** docs:
> adr
> architecture.md
> discovery
> requirements.md
> research
> reviews
> specs
> tests
> 
> docs/specs:
> _TEMPLATE.md
> app-admin.md
> app-cook.md
> app-customer.md
> app-rider.md
> capacity.md
> containers.md
> cooks.md
> delivery.md
> devops.md
> discovery.md
> fulfilment.md
> growth.md
> identity.md
> ledger.md
> menus.md
> orders.md
> subscriptions.md
> support.md
> ui-system.md
> 
> docs/tests:
> app-admin.md
> app-cook.md
> app-customer.md
> app-rider.md
> containers.md
> cooks.md
> delivery.md
> devops.md
> fulfilment.md
> growth.md
> identity.md
> ledger.md
> orders.md
> subscriptions.md
> support.md
>      152 docs/requirements.md
>       60 open-questions.md
>       88 d … [+677 chars]

- `Bash` Read core docs

> **tool result** # Dabba — Requirements (Phase 1)
> 
> Source: `docs/discovery/transcript.txt` (discovery call, ~5 min, cut off early) + product brief.
> Speakers: Aniruddha (founder/product), Rahul (operations), Mitul (delivery), Shatakshi (finance), Vandith (us).
> 
> ## 1. Transcript facts (evidence)
> 
> | # | Fact | Who | Time |
> |---|------|-----|------|
> | T1 | Home cooks (aunties, retired people) sell to office workers/students | Aniruddha | 00:15 |
> | T2 | Monthly subscription, paid in advance | Aniruddha | 00:44 |
> | T3 | Skip day, pause for holidays, deliver to other office "as long as they tell us in time" | Anirudd … [+28421 chars]

- `Bash` Extract sections 5-7 of specs batch 1

> **tool result** === orders
> ## 5. API
> | Method | Path | Role | Request | Response | Errors |
> |---|---|---|---|---|---|
> | GET | /api/v1/cook/orders | cook | `?date` (default today) | `{date, provisional: bool, totals:{all, byDiet{}, allergenCounts{}}, orders:[{id, seatLabel, diet, allergens, notes, status, changedSinceViewed, isReplacement}], lastViewedAt}` | VALIDATION_ERROR |
> | POST | /api/v1/cook/orders/board-viewed | cook | `{date}` | `{viewedAt}` | — |
> | POST | /api/v1/cook/orders/:id/status | cook | `{status:'PREPARING'|'READY', version}` | order (cook view) | INVALID_TRANSITION, VERSION_CONFLICT, NOT_TOD … [+22163 chars]

- `Bash` Extract sections 5-7 of specs batch 2

> **tool result** === ledger
> ## 5. API (prefix `/api/v1`; amounts are integer `*Paise`)
> | Method | Path | Role | Request | Response | Errors |
> |--------|------|------|---------|----------|--------|
> | POST | /payments/orders | customer | `{subscriptionId uuid, amountPaise int>0}` | `{paymentId, gatewayOrderId, amountPaise, gateway}` | VALIDATION_ERROR, FORBIDDEN |
> | POST | /payments/webhook/:gateway | public (signature) | raw body + `x-gateway-signature` | `200 {ok:true}` (also for duplicates) | INVALID_SIGNATURE 401, PAYMENT_AMOUNT_MISMATCH 422 |
> | GET | /ledger/me/balance | customer | — | `{prepaidPaise, credi … [+26642 chars]

- `Bash` Skim capacity, identity, app-admin references

> **tool result** ## 6. Service interface
> All functions accept optional trailing `tx?: Tx`; when given, they run inside a SAVEPOINT of the caller's transaction.
> ```ts
> export type CapacityRefType = 'subscription_seat'|'trial'|'order';
> export type ReleaseReason = 'skip'|'pause'|'cancel'|'reallocated'|'unfulfilled'|'expired'|'other';
> export interface Reservation { id: string; cookId: string; date: string; qty: number;
>   refType: CapacityRefType; refId: string; status: 'held'|'released' }
> export interface DayHeadroom { date: string; maxMeals: number; allocated: number; remaining: number; blocked: boolean }
> 
> reserve … [+12523 chars]

- `Bash` Identity service and task.md

> **tool result** Exit code 1
> ## 6. Service interface
> All functions accept optional trailing `tx?: Tx` (run inside caller's transaction).
> ```ts
> export type DietaryTag = 'veg'|'non_veg'|'egg'|'jain'|'no_onion_garlic';
> export type Allergen = 'peanut'|'tree_nut'|'dairy'|'gluten'|'soy'|'sesame'|'egg'|'fish'|'shellfish'|'mustard';
> export interface User { id: string; phone: string; role: Role; scopes: Scope[]; firstName: string|null;
>   lastName: string|null; email: string|null; city: string|null; status: 'active'|'blocked'; createdAt: string }
> export interface Address { id: string; userId: string; label: string; line … [+5429 chars]

- `Write` /Users/coditas/Documents/AI Engineer/session 4 /docs/specs/notifications.md

> **tool result** File created successfully at: /Users/coditas/Documents/AI Engineer/session 4 /docs/specs/notifications.md (file state is current in your context — no need to Read it back)

- `Bash` Peek test file format

> **tool result** # Containers — Test Cases
> Spec: `docs/specs/containers.md`. Clock injected; policy `container.missing_after_days = 3` unless stated. **P0** = mandatory automated.
> 
> | ID | Type | Requirement/AC | Scenario | Preconditions | Steps | Expected |
> |----|------|----------------|----------|---------------|-------|----------|
> | CON-T-01 | **P0** unit | CON-BR-2 | Holder deltas per kind | — | table-driven: each kind → expected customer/rider delta | matches CON-BR-2 exactly |
> | CON-T-02 | **P0** integration | CON-AC-1 | Dispatch on pickup | delivery pickup with containersCount 2 | sync pickup | movement  … [+1106 chars]

- `Write` /Users/coditas/Documents/AI Engineer/session 4 /docs/tests/notifications.md

> **tool result** File created successfully at: /Users/coditas/Documents/AI Engineer/session 4 /docs/tests/notifications.md (file state is current in your context — no need to Read it back)

- `Edit` /Users/coditas/Documents/AI Engineer/session 4 /docs/tests/notifications.md

- `Edit` /Users/coditas/Documents/AI Engineer/session 4 /docs/tests/notifications.md

> **tool result** The file /Users/coditas/Documents/AI Engineer/session 4 /docs/tests/notifications.md has been updated successfully. (file state is current in your context — no need to Read it back)

> **tool result** The file /Users/coditas/Documents/AI Engineer/session 4 /docs/tests/notifications.md has been updated successfully. (file state is current in your context — no need to Read it back)

- `Write` /Users/coditas/Documents/AI Engineer/session 4 /docs/specs/ops.md

> **tool result** File created successfully at: /Users/coditas/Documents/AI Engineer/session 4 /docs/specs/ops.md (file state is current in your context — no need to Read it back)

- `Write` /Users/coditas/Documents/AI Engineer/session 4 /docs/tests/ops.md

> **tool result** File created successfully at: /Users/coditas/Documents/AI Engineer/session 4 /docs/tests/ops.md (file state is current in your context — no need to Read it back)

- `Bash` Count lines of written files

> **tool result** 179 specs/notifications.md
>      184 specs/ops.md
>       31 tests/notifications.md
>       40 tests/ops.md
>      434 total

### Assistant · 2026-12-16 17:43:10

I wrote all four files. They are docs only, and nothing was committed.

**Files written:**
- `/Users/coditas/Documents/AI Engineer/session 4 /docs/specs/notifications.md` (179 lines, a bit over the 160 target). It uses the canonical `notify`, `raiseAlert`, `ackAlert` and `resolveAlert` signatures and the 11 AlertTypes exactly as given. Dedupe uses a partial unique index on open alerts and increments a count instead of adding a row. Inbox endpoints work the same for all four roles, and there is a channel adapter interface with a console adapter.
- `/Users/coditas/Documents/AI Engineer/session 4 /docs/tests/notifications.md`: 26 cases, 9 marked P0.
- `/Users/coditas/Documents/AI Engineer/session 4 /docs/specs/ops.md` (184 lines). Endpoints sit under `/api/v1/ops/*` to match the paths in `app-admin.md`, and each one is marked as needing the `ops` scope, the `finance` scope, or either.
- `/Users/coditas/Documents/AI Engineer/session 4 /docs/tests/ops.md`: 35 cases, 11 marked P0. They cover scope checks, audit rows being written, dashboard counts, SLA boundaries, job idempotency and policy versioning.

**Conflicts with other specs that need fixing:**
- **Alert types:** other specs raise alerts with names outside the canonical list (`delivery_exception`, `sync_conflict`, `REALLOCATION_ESCALATED`, `payout_failed`, `PREP_NOT_STARTED`, `ORDER_GENERATION_FAILED`, and others). `notifications.md` §3 maps each one to a canonical type and keeps the original name in `details.subtype`.
- **Severities:** other specs also use `high`, `medium` and `low`. I mapped `high` to `critical`, `medium` to `warning` and `low` to `info`.
- **Delivery's `resolveAlert(dedupeKey, actor, note)` call:** it doesn't fit the canonical `(alertId, …)` signature. I added an extra export, `resolveByDedupeKey`, for it.
- **Job endpoints:** orders, containers and ledger each expose their own job endpoints. I suggested they become thin aliases of `/ops/jobs/:name/run` so `job_runs` is the one record of every run. This is open question NQ-O1.

**External service functions ops depends on** (NEW means the function isn't in the owning module's spec yet and has to be added there):
- **subscriptions:** `isWorkingDay`, `settleEndedPeriods`; NEW `countActive(date)`, `listForUser(userId)`
- **orders:** `generateOrders`, `getOrder`; NEW `countByStatus(date)`, `listForDate(date, {statuses})` (delivery already assumes `listForDate` exists)
- **cooks:** `getCook`, `getCooks`, `getUnavailableOn`, `listUnavailability`, `declareUnavailability`; NEW `listCooks`, `countByStatus`, `verify`, `reject`, `suspend`, `reinstate`, `getStatusHistory`
- **capacity:** `getUtilisation`, `verifyIntegrity`
- **fulfilment:** `reallocateCookDate`; NEW `listRuns`
- **delivery:** `progress`, `findDelayed`, `listUnassignedOrders`, `listAvailableRiders`, `setRiderStatus`, `createRoute`, `assignOrders`; NEW `listRiders({status, date})`
- **containers:** `missingSummary`, `detectMissing`
- **support:** `countOpenComplaints`, `getCookRatingStatsBulk`, `getReliabilitySignals`; NEW `listComplaints({status, customerId?, cookId?})`
- **ledger:** `customerBalances`, `customerStatement`, `runWeeklyPayouts`, `runReconciliation`; NEW `pendingSummary()`, `listPayments(customerId)`
- **identity:** `getUser`, `getUsers`, `getAddress`; NEW `searchUsers`, `listAdmins(scope)` (`listAdmins` is also needed by notifications)
- **growth:** NEW `getCustomerGrowthSummary(userId)`
- **notifications:** `raiseAlert`, `ackAlert`, `resolveAlert`, `assignAlert`, `resolveByDedupeKey`, `listAlerts`, `countOpenAlerts`
- **core:** `policy.get`, `policy.list`, `policy.versions`, `policy.createVersion`, `policy.schemaFor`, `audit.write`, `audit.query`, `clock.now`, `db.tx`, `events.on`, `locks.withAdvisoryLock`
