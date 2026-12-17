# Orders — Specification
Requirements covered: COK-05, COK-07, COK-08, COK-10, FIN-03, FIN-04, CUS-04, CUS-06, ADM-01, ADM-05, NFR-01, NFR-03
Open questions touched: Q2, Q7, Q10, Q12 (+ new ORD-Q1..Q3 in §11)

## 1. Purpose
Turns the subscription schedule (`seat_days`) into one **meal order per seat per working day**, owns the order state machine, the cook order board (dietary notes, change visibility) and prep status. It is the only caller of `ledger.chargeDeliveredMeal`, and only on transition to DELIVERED (ADR-05).

## 2. Functional requirements
| ID | Requirement | Req |
|---|---|---|
| ORD-FR-1 | `generateOrders(date)` job: for every SCHEDULED seat-day of D create one order (status SCHEDULED), take over its capacity hold, then validate → CONFIRMED or REALLOCATING. Idempotent per date; resumable after crash. | COK-05, ADR-09 |
| ORD-FR-2 | Early generation for one cook's dates (`generateOrders(date, {cookId})`), used by fulfilment on unavailability. | FUL-02 |
| ORD-FR-3 | State machine with guarded, conditional transitions + `order_events` history. | — |
| ORD-FR-4 | Apply seat-day changes after generation (skip, address, prefs/allergens). | CUS-06, CUS-07 |
| ORD-FR-5 | Cook order board per date: confirmed orders + provisional seat-days, dietary notes, counts by diet, change flags since last view. | COK-07 |
| ORD-FR-6 | Cook prep status: PREPARING, READY (per order and bulk); `handed_over_at` mark. | COK-08 |
| ORD-FR-7 | DELIVERED → `ledger.chargeDeliveredMeal` in same transaction; emit `order.delivered`. No other status posts a charge. | FIN-03, FIN-04 |
| ORD-FR-8 | Ops: list/filter orders, cancel order (audited). | ADM-05 |
| ORD-FR-9 | Customer/member: view own orders and status. | CUS-04 |

## 3. Business rules
| ID | Rule | Source |
|---|---|---|
| ORD-BR-1 | Generation for D runs when `now ≥ subscriptions.getCutoffs(D).changeCutoffAt` (job polls every `orders.generation_poll_minutes`, default 5) and only if `subscriptions.isWorkingDay(D)`. | Q2, Q12 |
| ORD-BR-2 | Exactly one order per seat-day: `UNIQUE(seat_day_id)`; insert `ON CONFLICT DO NOTHING`. | — |
| ORD-BR-3 | Order snapshots at generation: `billed_price_paise` = period locked price, `cook_price_paise` = same (original cook), `funding`, diet, allergens, notes, address. | Q16, Q7 |
| ORD-BR-4 | Validation SCHEDULED→CONFIRMED requires `cooks.isAvailableOn(cookId, D)` AND `menus.checkMealCompatibility(cookId, D, {diet, allergens}).compatible`; else → REALLOCATING and `fulfilment.requestReallocation`. | FUL-01, T6 |
| ORD-BR-5 | Capacity: order holds 1 unit at `capacity_cook_id`. Released exactly once when the order enters SKIPPED, CANCELLED (from SCHEDULED/CONFIRMED/REALLOCATING), or UNFULFILLED. Retained for PREPARING+ (food made). Release happens in the same tx as the conditional status update. | ADR-03 |
| ORD-BR-6 | Customer skip on an order allowed while status ∈ {SCHEDULED, CONFIRMED, REALLOCATING} and `now < lateSkipUntil(D)`. | Q2 |
| ORD-BR-7 | Address change / prefs change after `changeCutoffAt` is rejected by subscriptions, **except** allergen/diet changes, which always propagate to non-terminal, pre-PICKED_UP orders, set `changed_at`, and re-run compatibility (incompatible + status CONFIRMED → REALLOCATING; PREPARING/READY → ops alert `ALLERGEN_CHANGE_AFTER_PREP`, critical). | T6 |
| ORD-BR-8 | Only DELIVERED triggers a charge. DELIVERY_FAILED never charges in MVP (customer-fault charging = ORD-Q1). | ADR-05 |
| ORD-BR-9 | Change visibility: `orders.changed_at` updated on any change relevant to cook (new, skip, reassignment in/out, diet/allergen/notes, cancel). Board flags `changedSinceViewed = changed_at > cook_board_views.viewed_at`. | COK-07 |
| ORD-BR-10 | Cook sees seat label (first name), diet, allergens, notes, count; never phone or address (NFR-03). | NFR-03 |
| ORD-BR-11 | Cook may set PREPARING/READY only for own orders with `delivery_date = today (IST)`; READY requires PREPARING. | COK-08 |

### 3.1 State machine (transition table — any other transition → INVALID_TRANSITION)
| From | To | Actor | Side effect |
|---|---|---|---|
| SCHEDULED | CONFIRMED | system | — |
| SCHEDULED, CONFIRMED | REALLOCATING | system/ops (fulfilment) | `realloc_run_id` set |
| SCHEDULED, CONFIRMED, REALLOCATING | SKIPPED | customer / fulfilment (opt-out) | release capacity |
| SCHEDULED, CONFIRMED, REALLOCATING, PREPARING, READY | CANCELLED | ops | release only if from SCHEDULED/CONFIRMED/REALLOCATING |
| CONFIRMED | PREPARING | cook | `prep_started_at` |
| PREPARING | READY | cook | `ready_at` |
| PREPARING | REALLOCATING | fulfilment (before `fulfilment.latest_reallocation_time`) | original cook's unit released by fulfilment |
| READY | PICKED_UP | delivery (rider) | `picked_at` |
| PICKED_UP | DELIVERED | delivery | `ledger.chargeDeliveredMeal`, `order.delivered` |
| PICKED_UP | DELIVERY_FAILED | delivery | reason required; no charge |
| REALLOCATING | CONFIRMED | fulfilment (new cook) | cook_id/capacity_cook_id/cook_price swapped |
| REALLOCATING | UNFULFILLED | fulfilment | release; never charged |
| UNFULFILLED | CONFIRMED | ops manual assign via fulfilment (before pickup window start, Q12) | extension to architecture — ORD-Q3 |

## 4. Data model
```sql
CREATE TABLE meal_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seat_day_id uuid NOT NULL UNIQUE, seat_id uuid NOT NULL, subscription_id uuid NOT NULL, period_id uuid NOT NULL,
  payer_user_id uuid NOT NULL, member_user_id uuid,
  delivery_date date NOT NULL,
  cook_id uuid NOT NULL, original_cook_id uuid NOT NULL, capacity_cook_id uuid,       -- NULL = no unit held
  status text NOT NULL CHECK (status IN ('SCHEDULED','CONFIRMED','PREPARING','READY','PICKED_UP','DELIVERED',
        'SKIPPED','REALLOCATING','UNFULFILLED','DELIVERY_FAILED','CANCELLED')),
  funding text NOT NULL CHECK (funding IN ('prepaid','trial')),
  billed_price_paise bigint NOT NULL CHECK (billed_price_paise >= 0),
  cook_price_paise bigint NOT NULL CHECK (cook_price_paise >= 0),
  address_id uuid NOT NULL, seat_label text NOT NULL, diet text NOT NULL, allergens text[] NOT NULL DEFAULT '{}', notes text,
  late_skip boolean NOT NULL DEFAULT false, status_reason text, realloc_run_id uuid,
  prep_started_at timestamptz, ready_at timestamptz, handed_over_at timestamptz, picked_at timestamptz,
  delivered_at timestamptz, charge_txn_id uuid UNIQUE,
  version int NOT NULL DEFAULT 1, changed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'DELIVERED' OR charge_txn_id IS NOT NULL),
  CHECK (status NOT IN ('SKIPPED','UNFULFILLED') OR capacity_cook_id IS NULL));
CREATE INDEX ON meal_orders (cook_id, delivery_date, status);
CREATE INDEX ON meal_orders (delivery_date, status);
CREATE INDEX ON meal_orders (payer_user_id, delivery_date); CREATE INDEX ON meal_orders (period_id, status);

CREATE TABLE order_events (
  id bigserial PRIMARY KEY, order_id uuid NOT NULL REFERENCES meal_orders(id),
  from_status text, to_status text NOT NULL, actor_id uuid, actor_role text NOT NULL, reason text,
  data jsonb, at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ON order_events (order_id, at);

CREATE TABLE order_generation_runs (
  delivery_date date NOT NULL, scope_cook_id uuid,                 -- NULL = full-day run
  status text NOT NULL CHECK (status IN ('RUNNING','COMPLETED','FAILED')),
  generated int NOT NULL DEFAULT 0, confirmed int NOT NULL DEFAULT 0, reallocating int NOT NULL DEFAULT 0,
  started_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz, error text);
CREATE UNIQUE INDEX ON order_generation_runs (delivery_date, COALESCE(scope_cook_id, '00000000-0000-0000-0000-000000000000'::uuid));

CREATE TABLE cook_board_views (
  cook_id uuid NOT NULL, delivery_date date NOT NULL, viewed_at timestamptz NOT NULL,
  PRIMARY KEY (cook_id, delivery_date));
```
Generation algorithm (per date, one tx per batch of 200 seat-days): upsert run row (`COMPLETED` → return existing summary) → `subscriptions.listSchedulableSeatDays` → `INSERT … ON CONFLICT (seat_day_id) DO NOTHING RETURNING id` → `subscriptions.markOrdered(seatDayId, orderId, tx)` (false → delete the just-inserted row, tx rollback of that seat-day) → validate every SCHEDULED order of D → CONFIRMED / REALLOCATING. Rerun after crash picks up remaining SCHEDULED seat-days and SCHEDULED orders.

## 5. API
| Method | Path | Role | Request | Response | Errors |
|---|---|---|---|---|---|
| GET | /api/v1/cook/orders | cook | `?date` (default today) | `{date, provisional: bool, totals:{all, byDiet{}, allergenCounts{}}, orders:[{id, seatLabel, diet, allergens, notes, status, changedSinceViewed, isReplacement}], lastViewedAt}` | VALIDATION_ERROR |
| POST | /api/v1/cook/orders/board-viewed | cook | `{date}` | `{viewedAt}` | — |
| POST | /api/v1/cook/orders/:id/status | cook | `{status:'PREPARING'|'READY', version}` | order (cook view) | INVALID_TRANSITION, VERSION_CONFLICT, NOT_TODAY, NOT_FOUND |
| POST | /api/v1/cook/orders/status | cook | `{date, status, orderIds?}` | `{updated[], failed[{id, code}]}` | — |
| POST | /api/v1/cook/orders/:id/handed-over | cook | — | order | INVALID_TRANSITION (needs READY) |
| GET | /api/v1/orders | customer | `?from&to&subscriptionId` | own (payer) + member's seat orders | — |
| GET | /api/v1/orders/:id | customer, admin | — | order + events (customer: no cook payout price) | NOT_FOUND |
| GET | /api/v1/admin/orders | admin(ops) | `?date&cookId&status&page` | paged | — |
| POST | /api/v1/admin/orders/:id/cancel | admin(ops) | `{reason}` (3..200 chars) | order | INVALID_TRANSITION |
| POST | /api/v1/admin/jobs/generate-orders | admin(ops) | `{date}` | run summary | CUTOFF_NOT_REACHED, NOT_WORKING_DAY |

For future dates where no orders exist the board returns `provisional: true` built from `subscriptions.getCookSchedule` (seat-days SCHEDULED), change flags computed from `seat_days.updated_at`.

## 6. Service interface
```ts
export type OrderStatus = 'SCHEDULED'|'CONFIRMED'|'PREPARING'|'READY'|'PICKED_UP'|'DELIVERED'|'SKIPPED'
  |'REALLOCATING'|'UNFULFILLED'|'DELIVERY_FAILED'|'CANCELLED';
// Actor = core Actor { id: string|null; role: Role|'system'; scopes } (docs/contracts.md)
export interface OrderView { id: string; seatDayId: string; seatId: string; periodId: string; subscriptionId: string; payerUserId: string; memberUserId: string|null;
  seatLabel: string; deliveryDate: string; cookId: string; originalCookId: string; capacityCookId: string|null; status: OrderStatus;
  funding: 'prepaid'|'trial'; billedPricePaise: number; cookPricePaise: number; addressId: string;
  diet: DietaryTag; allergens: Allergen[]; notes: string|null; deliveredAt: string|null; changedAt: string; version: number }
export function generateOrders(date: string, opts?: { cookId?: string }): Promise<{ generated: number; confirmed: number; reallocating: number }>;
export function transition(orderId: string, to: OrderStatus, actor: Actor,
  opts?: { expectedVersion?: number; reason?: string; at?: Date; data?: Record<string, unknown> }, tx?: Tx): Promise<OrderView>; // delivery uses READY(data.inferred)/PICKED_UP/DELIVERED/DELIVERY_FAILED(data.failReason)
/** in_tx handler of subscriptions `seat_day.changed` (was direct applySeatDayChange; cycle break). No-op if orderId null; throws ORDER_IN_PROGRESS etc. */
export function onSeatDayChanged(e: { seatDayId: string; subscriptionId: string; orderId: string|null;
  change: { kind: 'skip'; late: boolean } | { kind: 'unskip' } | { kind: 'address'; addressId: string }
    | { kind: 'prefs'; diet: DietaryTag; allergens: Allergen[]; notes: string|null } | { kind: 'cancel' } }, tx: Tx): Promise<void>;
/** after_commit handler of menus `menu.day_changed`: revalidate CONFIRMED orders; incompatible → emit order.reallocation_requested. */
export function onMenuDayChanged(e: { cookId: string; date: string; variant: DietaryTag; before: string[]; after: string[] }, tx: Tx): Promise<void>;
export function listForDate(date: string, f?: { statuses?: OrderStatus[]; cursor?: string; limit?: number }, tx?: Tx): Promise<{ items: OrderView[]; nextCursor: string|null }>; // delivery, ops
export function countByStatus(date: string, tx?: Tx): Promise<Record<OrderStatus, number>>;               // ops tiles
export function getDeliveryDetails(orderIds: string[], tx?: Tx): Promise<Array<{ orderId: string; date: string; status: OrderStatus;
  cookId: string; customerId: string; addressId: string; address: Address; recipientFirstName: string; mealLabel: string;
  slot: { start: string; end: string }; readyAt: string|null }>>;                                           // delivery
export function getCookReliabilityStats(cookIds: string[], sinceDate: string, tx?: Tx): Promise<Map<string, { assigned: number; fulfilled: number }>>; // discovery
export function getPeriodOrderStats(periodIds: string[], tx?: Tx): Promise<Map<string, { deliveredCount: number; deliveredPaise: number; allTerminal: boolean }>>; // settlement job
export function listForReconciliation(from: string, to: string, tx?: Tx): Promise<Array<{ orderId: string; status: OrderStatus; deliveryDate: string }>>; // ops → ledger recon
/** fulfilment: claim for reallocation; false if already claimed / not eligible. */
export function beginReallocation(orderId: string, runId: string, tx: Tx): Promise<boolean>;
export function completeReallocation(orderId: string, runId: string,
  result: { kind: 'assigned'; cookId: string; cookPricePaise: number } | { kind: 'unfulfilled'; reason: string } | { kind: 'opted_out' },
  tx: Tx): Promise<OrderView>;                                    // caller has already reserved at new cook; orders releases nothing here except via capacity_cook_id swap rules
export function listOrdersForCookDate(cookId: string, date: string, statuses: OrderStatus[], tx?: Tx): Promise<OrderView[]>;
export function getOrder(orderId: string, tx?: Tx): Promise<OrderView|null>;
// getChargeContext → internal; sumDeliveredForPeriod / allTerminalForPeriod → replaced by getPeriodOrderStats (docs/contracts.md)
```
`completeReallocation` capacity contract: `assigned` sets `capacity_cook_id = newCookId` (fulfilment already called `capacity.reassign({refType, refId: seatId, date, toCookId})` in the same tx); `unfulfilled`/`opted_out` → orders calls `capacity.release({refType, refId: seatId, date, reason})` if `capacity_cook_id` not null and sets it NULL. Capacity ref of an order = its seat-day ref (`'subscription_seat'|'trial'`, seatId).

### 6.1 Dependencies
| Function | Used for |
|---|---|
| `subscriptions.listSchedulableSeatDays`, `markOrdered`, `getCookSchedule`, `getCutoffs`, `isWorkingDay` | generation, board, cutoffs |
| `capacity.release({refType, refId: seatId, date, reason}, tx)` | ORD-BR-5 |
| `cooks.isAvailableOn(cookId, date)` | validation |
| `menus.checkMealCompatibility(cookId, date, {diet, allergens})` → `{compatible, reasons[]}` | validation |
| `identity.getAddress`, `identity.getCookSafeCustomerViews` | `getDeliveryDetails` composition |
| emit `order.reallocation_requested {orderIds, cookId, date, trigger}` (after_commit; fulfilment listens — **no direct fulfilment call**, cycle break) | REALLOCATING |
| `ledger.chargeDeliveredMeal({orderId, payerUserId, cookId, deliveryDate, billedPricePaise, cookPricePaise, funding}, tx)` → `{txnId, created}` (key `charge:{orderId}` derived by ledger; ledger never calls orders) | ORD-FR-7 |
| `notifications.notify(userId, {type, title, body, entityType?, entityId?}, tx)`, `notifications.raiseAlert({severity, type, entityType, entityId, message, dedupeKey}, tx)` | §7 |
| `policy.get`, `audit.write(entry, tx)`, `clock.now`, `events.emit(name, payload, tx)` | — |

## 7. Events / notifications / alerts emitted
| Event / message | Trigger | Recipient |
|---|---|---|
| `order.delivered` {orderId, payerUserId, cookId, deliveryDate, funding, deliveredAt, chargeTxnId} (after_commit) | DELIVERED | growth (referral qualify), support |
| `order.status_changed` {orderId, from, to, cookId, previousCookId?, deliveryDate, version} (in_tx) | every transition | delivery (`onOrderStatusChanged`), ops dashboard |
| `order.reallocation_requested` {orderIds, cookId, date, trigger} (after_commit) | → REALLOCATING | fulfilment |
| notify `ORDER_CHANGED` | change after cook viewed board (ORD-BR-9) | cook |
| notify `ORDERS_CONFIRMED` {date, count} | generation complete | each cook |
| alert `ORDER_GENERATION_FAILED` (high) | run FAILED | ops |
| alert `ALLERGEN_CHANGE_AFTER_PREP` (critical) | ORD-BR-7 | ops + cook notify |
| alert `PREP_NOT_STARTED` (medium) | CONFIRMED at `pickup.window_start − orders.prep_alert_minutes` (Q12; ORD-Q2) | ops |

## 8. Validations
`date` ISO, ±`orders.board_days_ahead` (7) for board. Status body enum. `version` int. Bulk `orderIds` ≤ 200, uuid. Cancel reason 3–200 chars.

## 9. Error handling
| Code | HTTP |
|---|---|
| VALIDATION_ERROR | 400 |
| FORBIDDEN | 403 |
| NOT_FOUND (also for other cook's order — no existence leak) | 404 |
| INVALID_TRANSITION, VERSION_CONFLICT, NOT_TODAY, CUTOFF_NOT_REACHED | 409 |
| NOT_WORKING_DAY | 422 |
| CHARGE_FAILED (ledger error; transition rolled back) | 500 |

## 10. Permissions
| Endpoint | Rule |
|---|---|
| /cook/orders* | role `cook`, `order.cook_id = req.user.cookId`; replaced-away orders (now other cook) invisible except as "moved" count |
| /orders* | role `customer`, `payer_user_id = me` OR `member_user_id = me` (member sees own seat only) |
| /admin/orders*, jobs | `admin` scope `ops`; cancel audited |
| `transition` to PICKED_UP/DELIVERED/DELIVERY_FAILED | only via delivery service (rider ownership checked there) |

## 11. Edge cases
- Generation rerun same date → no duplicates (unique seat_day_id); COMPLETED run returns cached summary.
- Seat skipped concurrently with generation → `markOrdered` conditional on SCHEDULED fails → order not created, capacity released by subscriptions only.
- DELIVERED replayed (rider offline sync twice) → second call INVALID_TRANSITION/no-op, single charge (`charge_txn_id` UNIQUE + ledger idempotency key).
- Ledger post fails → DELIVERED not committed.
- Cook views board, then a replacement order arrives → flagged `changedSinceViewed`, cook notified.
- Holiday / non-working day → job no-op.
- Order for a trial seat → `funding='trial'` passed to ledger (cost → `platform:trial_expense`, Q7).
- New open questions: **ORD-Q1** is a DELIVERY_FAILED with customer at fault (not reachable, wrong address) chargeable? (default: never). **ORD-Q2** prep-not-started alert lead time (`orders.prep_alert_minutes`=60). **ORD-Q3** allow ops to revive UNFULFILLED → CONFIRMED (extends architecture state machine)?

## 12. Acceptance criteria
- ORD-AC-1 Given 3 seats × SCHEDULED seat-days for D, When `generateOrders(D)` runs twice, Then exactly 3 orders exist, CONFIRMED, and capacity allocated unchanged (no double reservation).
- ORD-AC-2 Given cook unavailable on D, When generation runs, Then orders → REALLOCATING and one `order.reallocation_requested` event emitted with their ids.
- ORD-AC-3 Given an order PICKED_UP, When delivery transitions to DELIVERED, Then exactly one ledger charge with key `charge:order:{id}` and `order.delivered` emitted.
- ORD-AC-4 Given orders end SKIPPED / UNFULFILLED / DELIVERY_FAILED / CANCELLED, Then no ledger charge exists for them.
- ORD-AC-5 Given cook viewed board at T, When an order is skipped at T+1, Then board shows `changedSinceViewed=true` for it and cook receives ORDER_CHANGED.
- ORD-AC-6 Given cook A, When A requests cook B's order or B's board, Then 404 and no data.
- ORD-AC-7 Given order CONFIRMED, When cook sets READY directly, Then 409 INVALID_TRANSITION.
- ORD-AC-8 Board response contains seat label, diet, allergens, notes only — no address, phone or customer surname.
