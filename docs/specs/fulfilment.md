# Fulfilment — Specification
Requirements covered: FUL-01, FUL-02, FUL-03, FUL-04, FUL-05, FUL-06, FUL-07, COK-05, COK-06, ADM-05, FAIR-01, FAIR-02, NFR-01
Open questions touched: Q10, Q12, Q20, Q2 (+ new FUL-Q1..Q4 in §11)

## 1. Purpose
Keeps the T8 promise when a cook can't cook: finds affected orders, picks a compatible replacement cook fairly, allocates atomically without overbooking, notifies everyone, or escalates to ops leaving the order UNFULFILLED (never charged). Records price difference for FUL-07.

## 2. Functional requirements
| ID | Requirement | Req |
|---|---|---|
| FUL-FR-1 | Handle `cook.unavailable` (self or ops declared) for a date range: for each working date, early-generate orders for that cook (`orders.generateOrders(date,{cookId})`) and reallocate them. | FUL-01, COK-06 |
| FUL-FR-2 | Affected orders = cook's orders on D with status ∈ {SCHEDULED, CONFIRMED, PREPARING*}; *PREPARING only if `now < D @ fulfilment.latest_reallocation_time`. | FUL-02 |
| FUL-FR-3 | Also triggered per order by orders (menu incompatible / allergen change) and by ops manually. | FUL-01 |
| FUL-FR-4 | Candidates: hard filters then fair rank (§3.1). | FUL-03, FAIR-01/02 |
| FUL-FR-5 | Allocate: in one tx — `capacity.reserve(new,D,1)` → on false try next candidate; on true `capacity.release(old,D,1)` (if held) + `orders.completeReallocation(assigned)` + reallocation record. | FUL-04 |
| FUL-FR-6 | Notify customer (payer + member), original cook, replacement cook, ops summary. | FUL-05 |
| FUL-FR-7 | No candidate → order UNFULFILLED, ops alert, customer notified; never charged. | FUL-06 |
| FUL-FR-8 | Opt-out (Q10): subscription `replacementOptOut=true` → order SKIPPED (reason `COOK_UNAVAILABLE_OPT_OUT`), no charge, customer notified. | Q10 |
| FUL-FR-9 | Record billed vs replacement cook price; ledger books difference at delivery to `platform:replacement_subsidy`. | FUL-07 |
| FUL-FR-10 | Ops: view runs/attempts, re-run for a cook/date, manual assign (hard filters still enforced). | ADM-05 |

## 3. Business rules
| ID | Rule | Source |
|---|---|---|
| FUL-BR-1 | Hard filters (never weighted, all must pass): (a) `cooks.getCook` status `active` AND `verified`; (b) `cooks.isAvailable(c, D)`; (c) `c ≠ original_cook_id` and `c ≠ current cook_id`; (d) `cooks.servesAddress(c, order.addressId)`; (e) `menus.checkCompatibility(c, D, {diet, allergens})` compatible — unpublished menu ⇒ incompatible; (f) remaining capacity > 0 (`capacity.getRemaining`, pre-check only — authoritative check is `capacity.reserve`). | Q10, ADR-13, T6 |
| FUL-BR-2 | Rank surviving candidates with `discovery.rankCooks({cookIds, addressId, date})` (weights `ranking.*`, Q20, new-cook boost included). Ties → lower `cook_price_paise`, then cookId. | Q20, FAIR-01/02 |
| FUL-BR-3 | Try candidates in rank order, max `fulfilment.max_candidates_per_order` (default 10, FUL-Q1). First successful `capacity.reserve` wins. | FUL-04 |
| FUL-BR-4 | Customer billed original locked `billed_price_paise`; replacement cook paid own `menus.getMealPrice(c, D)` → `cook_price_paise`. No price-based filter (FUL-Q2). Subsidy = cook_price − billed (signed) recorded in `order_reallocations.subsidy_paise`; posted by ledger only on DELIVERED. | Q10 |
| FUL-BR-5 | Orders of the same address & date are processed consecutively and the previously chosen cook is tried first if it passes filters (keeps flatmates on one cook/rider route). Not a hard rule. | T6 |
| FUL-BR-6 | After `D @ fulfilment.latest_reallocation_time` (default 09:30 IST, FUL-Q3) no automatic reallocation: affected orders → UNFULFILLED + critical alert. | Q12 |
| FUL-BR-7 | Idempotency/concurrency: one RUNNING run per (cook, date) (partial unique index); each order claimed via `orders.beginReallocation(orderId, runId)` (conditional UPDATE) — an order is processed by exactly one run. Second trigger while running → returns existing run id; after completion a new run processes only still-REALLOCATING/affected orders. | NFR-01 |
| FUL-BR-8 | Opt-out checked before searching (FUL-FR-8). Customer may still late-skip the replacement (subscriptions rules, Q2). | Q10, Q2 |
| FUL-BR-9 | Each order is its own tx (one failure doesn't roll back others); notifications written in same tx (outbox). | — |

### 3.1 Algorithm (per order, tx)
```
claim = orders.beginReallocation(o, run)            -- false → attempt SKIPPED_ALREADY_HANDLED
if subscription.replacementOptOut → completeReallocation(opted_out) → notify → done
if now ≥ latest_reallocation_time → escalate
cands = hardFilter(allActiveVerifiedCooksServing(o.addressId, D)) ; ranked = discovery.rankCooks(cands)
for c in ranked[:max]:
   if capacity.reserve(c, D, 1, tx): release old hold; completeReallocation(assigned,c,price); record; notify; done
   else attempt(NO_CAPACITY)
escalate: completeReallocation(unfulfilled) (releases hold) ; alert ; notify customer
```

## 4. Data model
```sql
CREATE TABLE reallocation_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cook_id uuid NOT NULL, delivery_date date NOT NULL,
  trigger text NOT NULL CHECK (trigger IN ('COOK_UNAVAILABLE','MENU_INCOMPATIBLE','ALLERGEN_CHANGE','OPS_MANUAL','GENERATION')),
  unavailability_id uuid, triggered_by uuid,
  status text NOT NULL CHECK (status IN ('RUNNING','COMPLETED','FAILED')),
  affected int NOT NULL DEFAULT 0, reallocated int NOT NULL DEFAULT 0, unfulfilled int NOT NULL DEFAULT 0, opted_out int NOT NULL DEFAULT 0,
  started_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz, error text);
CREATE UNIQUE INDEX one_running_run ON reallocation_runs (cook_id, delivery_date) WHERE status = 'RUNNING';
CREATE INDEX ON reallocation_runs (delivery_date, status);

CREATE TABLE reallocation_attempts (
  id bigserial PRIMARY KEY, run_id uuid NOT NULL REFERENCES reallocation_runs(id), order_id uuid NOT NULL,
  candidate_cook_id uuid, rank int, score numeric(6,4),
  outcome text NOT NULL CHECK (outcome IN ('ALLOCATED','NO_CAPACITY','FILTERED','ESCALATED','OPTED_OUT','SKIPPED_ALREADY_HANDLED','TOO_LATE')),
  filter_reasons jsonb, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ON reallocation_attempts (order_id);

CREATE TABLE order_reallocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL, run_id uuid REFERENCES reallocation_runs(id),
  from_cook_id uuid NOT NULL, to_cook_id uuid,
  outcome text NOT NULL CHECK (outcome IN ('ASSIGNED','UNFULFILLED','OPTED_OUT')),
  billed_price_paise bigint NOT NULL, from_cook_price_paise bigint NOT NULL, to_cook_price_paise bigint,
  subsidy_paise bigint,                               -- to_cook_price − billed; NULL unless ASSIGNED
  decided_by text NOT NULL CHECK (decided_by IN ('system','ops')), actor_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((outcome = 'ASSIGNED') = (to_cook_id IS NOT NULL)));
CREATE INDEX ON order_reallocations (order_id); CREATE INDEX ON order_reallocations (to_cook_id, created_at);
```

## 5. API
| Method | Path | Role | Request | Response | Errors |
|---|---|---|---|---|---|
| GET | /api/v1/admin/fulfilment/runs | admin(ops) | `?date&cookId&status` | runs[] | — |
| GET | /api/v1/admin/fulfilment/runs/:id | admin(ops) | — | run + attempts[] | NOT_FOUND |
| POST | /api/v1/admin/fulfilment/reallocate | admin(ops) | `{cookId, date, orderIds?, reason}` | run summary | RUN_IN_PROGRESS (returns runId), NOT_WORKING_DAY |
| GET | /api/v1/admin/fulfilment/orders/:id/candidates | admin(ops) | — | `[{cookId, name, score, remaining, pricePaise, filteredOut?:{reasons[]}}]` | NOT_FOUND |
| POST | /api/v1/admin/fulfilment/orders/:id/assign | admin(ops) | `{cookId, reason}` | order | HARD_FILTER_FAILED{reasons}, CAPACITY_UNAVAILABLE, INVALID_TRANSITION, TOO_LATE |
| GET | /api/v1/orders/:id/reallocation | customer (owner/member) | — | `{status, newCookName?, reason}` (no prices) | NOT_FOUND |

Cook unavailability itself is declared in the cooks module (`/cook/unavailability`, `/admin/cooks/:id/unavailability`); fulfilment subscribes to its event.

## 6. Service interface
```ts
export interface RunSummary { runId: string; cookId: string; date: string; affected: number; reallocated: number; unfulfilled: number; optedOut: number; status: 'RUNNING'|'COMPLETED'|'FAILED' }
export interface Candidate { cookId: string; score: number; remaining: number; cookPricePaise: number }
/** after_commit handler of cooks `cook.unavailability_declared` (was onCookUnavailable / 'cook.unavailable'). Idempotent per (unavailabilityId, date). */
export function onUnavailabilityDeclared(e: { cookId: string; unavailabilityId: string; startDate: string; endDate: string;
  isShortNotice: boolean; declaredRole: 'cook'|'admin'; declaredBy: string }, tx: Tx): Promise<RunSummary[]>;
/** after_commit handler of `cook.suspended`. */
export function onCookSuspended(e: { cookId: string; actorId: string; reason: string }, tx: Tx): Promise<RunSummary[]>;
/** after_commit handler of orders `order.reallocation_requested` (replaces requestReallocation; cycle break). */
export function onReallocationRequested(e: { orderIds: string[]; cookId: string; date: string; trigger: Trigger }, tx: Tx): Promise<RunSummary>;
export function reallocateCookDate(input: { cookId: string; date: string; trigger: Trigger; orderIds?: string[]; actorId?: string }): Promise<RunSummary>;
export function findCandidates(orderId: string, tx?: Tx): Promise<{ eligible: Candidate[]; filtered: Array<{ cookId: string; reasons: string[] }> }>;
export function manualAssign(orderId: string, cookId: string, actor: Actor, reason: string): Promise<OrderView>;
export function listRuns(f: { date: string; cookId?: string; status?: RunSummary['status'][] }): Promise<RunSummary[]>;   // ops
export function getReallocationForOrder(orderId: string): Promise<{ fromCookId: string; toCookId: string|null; billedPricePaise: number; cookPricePaise: number|null; subsidyPaise: number|null }|null>; // ops/admin only — ledger & support must NOT call (cycle)
```

### 6.1 Dependencies
| Function | Purpose |
|---|---|
| `cooks.getCook(id)` (`status==='verified'`); `cooks.isAvailableOn(id, date)`; `cooks.servesLocation(id, point)` (point via `identity.getAddress`) | FUL-BR-1 |
| `menus.checkMealCompatibility(cookId, date, {diet, allergens})`; price = `RankedCook.compatiblePlans[0].pricePerMealPaise` (was `menus.getMealPrice`) | filters, price |
| `capacity.reassign({refType, refId: seatId, date, toCookId}, tx)` (throws CAPACITY_EXHAUSTED/COOK_UNAVAILABLE → next candidate); `capacity.getHeadroom` | FUL-04 |
| `discovery.findReplacementCandidates({date, point, people, qty, excludeCookIds})` → `RankedCook[]` (was `rankCooks`; also replaces `cooks.listServingCooks`) | FUL-BR-2 |
| `support.getReliabilitySignals(cookId, from, to)` (optional) | ranking |
| `orders.generateOrders(date, {cookId})`, `listOrdersForCookDate`, `beginReallocation`, `completeReallocation`, `getOrder` | lifecycle |
| `subscriptions.getSubscriptionSummary(id)`, `subscriptions.workingDays(from,to)`, `subscriptions.getCutoffs(date)` | opt-out, dates |
| `notifications.notify(userId, {type, title, body, entityType?, entityId?}, tx)`; `notifications.raiseAlert({severity, type, entityType, entityId, message, dedupeKey}, tx)` | FUL-05/06 |
| `ledger.chargeDeliveredMeal` (indirect, via orders) books `cook_price − billed` to `platform:replacement_subsidy` | FUL-07 |
| `policy.get`, `audit.write(entry, tx)`, `clock.now`, `events.on('cook.unavailability_declared' \| 'cook.suspended' \| 'order.reallocation_requested', …, 'after_commit')` | — |

## 7. Events / notifications / alerts emitted
| Message | When | To |
|---|---|---|
| notify `MEAL_REASSIGNED` {date, newCookName, lateSkipUntil} | assigned | payer + seat member |
| notify `ORDERS_MOVED` {date, count} | assigned away | original cook |
| notify `NEW_REPLACEMENT_ORDERS` {date, count, dietary summary} | assigned in | replacement cook (ORDER_CHANGED flag on board) |
| notify `MEAL_UNFULFILLED` {date, "you will not be charged"} | escalated | payer + member |
| notify `MEAL_SKIPPED_OPT_OUT` | opt-out | payer + member |
| alert `REALLOCATION_ESCALATED` (high; critical if after latest time) dedupe `realloc:{cook}:{date}` | ≥1 unfulfilled | ops |
| alert `COOK_UNAVAILABLE_IMPACT` (info) {affected, reallocated, unfulfilled} | run completed | ops |
| event `fulfilment.run_completed` | run completed | ops dashboard |

## 8. Validations
`date` ISO and working day; `orderIds` ⊂ orders of that cook/date; `reason` 3–200 chars; manual `cookId` must pass all hard filters (no override of allergen/diet ever).

## 9. Error handling
| Code | HTTP |
|---|---|
| VALIDATION_ERROR | 400 |
| FORBIDDEN | 403 |
| NOT_FOUND | 404 |
| RUN_IN_PROGRESS, INVALID_TRANSITION, CAPACITY_UNAVAILABLE, TOO_LATE | 409 |
| HARD_FILTER_FAILED, NOT_WORKING_DAY | 422 |
Run-level exception → run FAILED, alert `REALLOCATION_RUN_FAILED` (critical); claimed-but-unprocessed orders stay REALLOCATING and are picked up by the next run (sweeper every `fulfilment.sweep_minutes`=5 re-runs any (cook,date) with REALLOCATING orders and no RUNNING run).

## 10. Permissions
Admin endpoints: `admin` scope `ops`, all mutations audited (actor, before/after). Customer reallocation view: payer or seat member only. Cooks never see other cooks' prices or customer contact data. System handlers run as `system` actor.

## 11. Edge cases
- Two runs (cook A and cook B unavailable) both target cook C with 1 slot → one reserve succeeds; other order tries next candidate or escalates. C never exceeds capacity.
- Reallocation vs new subscription for C on D at the last slot → exactly one wins (same `capacity.reserve`).
- Same unavailability event delivered twice / self + ops declare → single RUNNING run; orders claimed once.
- Replacement cook later becomes unavailable → new run for (C, D) reallocates those orders again (excludes original and C).
- Cook marks available again after reallocation → no automatic move-back (FUL-Q4).
- Seat with allergen not covered by any published menu → UNFULFILLED, never "closest match".
- Customer skips while order REALLOCATING → `beginReallocation` / `completeReallocation` conditional fails; release happens once (orders).
- New open questions: **FUL-Q1** max candidates tried / max distance? **FUL-Q2** cap on replacement price premium the platform will subsidise? **FUL-Q3** latest automatic reallocation time (placeholder 09:30 IST). **FUL-Q4** move orders back if original cook becomes available again?

## 12. Acceptance criteria
- FUL-AC-1 Given cook A with 5 CONFIRMED orders on D and cook B compatible with 5 free slots, When A is marked unavailable, Then 5 orders CONFIRMED with cook B, A.allocated −5, B.allocated +5, notifications to 5 customers, A, B and ops.
- FUL-AC-2 Given a seat allergic to peanut and the only nearby cook's menu contains peanut, Then that cook is filtered (reason `ALLERGEN`) and the order goes UNFULFILLED with an ops alert.
- FUL-AC-3 Given cook C has 1 slot left and two concurrent runs each need 1 slot at C, Then exactly one order is assigned to C and C.allocated = C.max_meals.
- FUL-AC-4 Given an UNFULFILLED order, Then no ledger charge exists and the customer received MEAL_UNFULFILLED.
- FUL-AC-5 Given billed 8000 paise and replacement cook price 9000, When delivered, Then customer prepaid debited 8000 and 1000 booked to `platform:replacement_subsidy`.
- FUL-AC-6 Given `replacementOptOut=true`, Then order SKIPPED, capacity released, no candidate search, no charge.
- FUL-AC-7 Given unavailability event processed twice, Then one run's reallocation records exist and capacity counters equal a single processing.
