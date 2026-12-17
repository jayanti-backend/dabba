# Subscriptions — Specification
Requirements covered: CUS-03, CUS-04, CUS-05, CUS-06, CUS-07, CUS-08, CUS-09, CUS-10, CUS-12 (trial subscription creation), COK-03, COK-05, FIN-02, FIN-04, NFR-01, NFR-09
Open questions touched: Q2, Q3, Q4, Q7, Q10, Q12, Q13, Q16 (+ new SUB-Q1..Q7 in §11)

## 1. Purpose
Owns the customer's commitment to a cook: subscription, billing periods (price-locked), seats (shared subscriptions), the per-seat per-working-day schedule (`seat_days`), the working-day calendar, cutoffs, and capacity holds for scheduled meals. Moves no money itself: advance payment lands in `customer:{owner}:prepaid` via `ledger.recordPayment`; meals are charged only on DELIVERED by `orders` (ADR-05).

### 1.1 Decision — when capacity is reserved
| Option | Overbooking safe | Keeps T8 promise ("lunch every working day", paid in advance) | Cost |
|---|---|---|---|
| A. **At subscribe/renew, for every scheduled seat-day of the period** (chosen) | Yes (ADR-03) | Yes: a paid seat-day always has a slot | Cook can't lower `max_meals` below committed (capacity rejects); capacity rows for future dates must be materialised from cook default by `capacity.reserve` |
| B. At order generation (cutoff D-1) | Yes | **No**: paid customer can find cook full at 22:00 D-1 | — |
| C. Hybrid (reserve N days ahead) | Yes | Partially | Two code paths, harder to test |

Rules: one unit per seat per date (`capacity.reserve(cookId, date, seatCount, tx)`), all dates in one transaction, **ascending date order** (deadlock avoidance); any `false` → whole transaction rolls back. Released (`capacity.release`) on skip, pause, holiday, seat removal, cancellation, payment-hold expiry. Re-reserved on unskip / resume. After order generation the hold is owned by the order (`seat_days.capacity_held=false`, order's `capacity_cook_id` set) — exactly one owner at any time, so release happens once.

## 2. Functional requirements
| ID | Requirement | Req |
|---|---|---|
| SUB-FR-1 | Create subscription for a cook plan: start date, N seats (each: label, diet, allergens, notes, default address). Creates period 1 + seat_days for working days, reserves capacity, creates payment intent for amount due. | CUS-03, CUS-10, COK-05 |
| SUB-FR-2 | Activate on `payment.captured` (ledger has already run `recordPayment` → prepaid credit). Hold expires after `subscription.payment_hold_minutes` → release capacity, status PAYMENT_EXPIRED. | CUS-03, FIN-02 |
| SUB-FR-3 | Trial subscription: 1 seat, `trial.meals` working days, no payment, requires `growth.claimTrial`. | CUS-12 |
| SUB-FR-4 | Seats: invite member by phone, member accept/leave, owner remove seat; per-seat diet/allergens/notes/default address. | CUS-09, CUS-10 |
| SUB-FR-5 | Skip / unskip a seat-day; late skip window. | CUS-06 |
| SUB-FR-6 | Pause date range (all seats); resume from a date (re-reserve, partial allowed). | CUS-05 |
| SUB-FR-7 | Per-seat per-day address override. | CUS-07 |
| SUB-FR-8 | Expose cutoffs for any date before acting (`GET /calendar/cutoffs`). | CUS-08 |
| SUB-FR-9 | Renewal: next period at current plan price, same seats, reserve capacity, pay (credit applied first). | CUS-03, COK-03 |
| SUB-FR-10 | Cancellation (owner/ops): future changeable seat-days CANCELLED, capacity released; settlement refund vs credit. | FIN-04 |
| SUB-FR-11 | Period settlement job: unused funded amount → credit or refund per policy. | FIN-04 |
| SUB-FR-12 | Working-day calendar: weekdays policy + ops-managed holidays. | NFR-09 |
| SUB-FR-13 | Subscription view: seats, upcoming seat-days, meals scheduled/delivered/skipped per seat, balances. | CUS-04 |
| SUB-FR-14 | Replacement opt-out flag per subscription. | Q10 |

## 3. Business rules
| ID | Rule | Source |
|---|---|---|
| SUB-BR-1 | Working day = weekday ∈ `calendar.working_weekdays` (default `[1..5]`, ISO Mon=1) AND not in `holidays`. | Q12 |
| SUB-BR-2 | `changeCutoffAt(D)` = `D` at `delivery.window_start` (default 12:00 IST) − `cutoff.change_hours_before_delivery_day` h (default 14 → 22:00 D-1). Skip/unskip/pause/resume/address/seat changes for D allowed only before it. | Q2, Q12 |
| SUB-BR-3 | Late skip: after change cutoff, before `D` at `cutoff.late_skip_until` (default 07:00) → allowed, never charged (T5), `late=true`. Cook compensation = `late_skip.cook_compensation_pct` (default 0); if > 0 call `ledger.compensateLateSkip` (funding party = SUB-Q3). No pause/address change in late window. | Q2, Q3 |
| SUB-BR-4 | Policy values read at action time: `policy.get(key, clock.now())`. | ADR-06 |
| SUB-BR-5 | Period = `start_date` .. `start_date + 1 month − 1 day`; scheduled seat-days = working days × active seats. `start_date` ≥ first date whose change cutoff is in the future. | Q12, SUB-Q1 |
| SUB-BR-6 | Price lock: `price_per_meal_paise` copied from `menus.getPlan` at period creation; unchanged for that period regardless of cook price edits. Renewal uses the then-current plan price. | Q16 |
| SUB-BR-7 | Amount due = price × scheduled seat-days − credit applied (min(available credit, total); credit moved credit→prepaid via `ledger.post`, idempotency `sub-credit:{periodId}`). If due = 0 → activate immediately. | Q4 |
| SUB-BR-8 | Owner is sole payer; all charges, credits, refunds on owner's accounts; consumption tracked per seat. | Q13 |
| SUB-BR-9 | Cook dates already unavailable / zero capacity at subscribe: reject `CAPACITY_UNAVAILABLE` with dates, unless `excludeUnavailableDates=true` → those dates get no seat-day (not paid). | T8 |
| SUB-BR-10 | Address (default or override) must be served: `cooks.servesAddress(cookId, addressId)`; address must belong to owner or that seat's member. | CUS-07 |
| SUB-BR-11 | Seat count fixed per period; adding seats only at renewal (SUB-Q2). Removing a non-last seat allowed anytime (future changeable days). | Q13 |
| SUB-BR-12 | Settlement (period end, or cancellation once all its orders are terminal): `unused = funded_paise − Σ billed_price of DELIVERED orders of period` (`orders.sumDeliveredForPeriod`). `balance.period_end_action` = `credit` → `ledger.post` prepaid→credit; `refund` → `ledger.requestRefund`. Cancellation: owner chooses `refund` (finance approval) or `credit`. | Q4 |
| SUB-BR-13 | Cancellation effective from first date whose change cutoff is in the future; already generated orders proceed normally (late skip still possible). | Q2 |
| SUB-BR-14 | Pause does not extend the period (unused meals settle per Q4). | SUB-Q4 |
| SUB-BR-15 | Replacement opt-out (`replacement_opt_out`, default `policy fulfilment.default_opt_out`=false) read by fulfilment. | Q10 |
| SUB-BR-16 | Trial: 1 seat, first `trial.meals` working days from start, funding `trial`, price = plan price (cook paid full; cost → `platform:trial_expense` at delivery). | Q7 |
| SUB-BR-17 | Holiday added for D after `changeCutoffAt(D)` → rejected (`HOLIDAY_AFTER_CUTOFF`); ops cancel orders instead. Removing a holiday does not re-create seat-days (SUB-Q5). | Q12 |

## 4. Data model
```sql
CREATE TABLE holidays (
  date date PRIMARY KEY, name text NOT NULL, created_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now());

CREATE TABLE subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL, cook_id uuid NOT NULL, plan_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('paid','trial')),
  status text NOT NULL CHECK (status IN ('PENDING_PAYMENT','ACTIVE','PAYMENT_EXPIRED','CANCELLED','EXPIRED')),
  trial_id uuid, replacement_opt_out boolean NOT NULL DEFAULT false,
  cancelled_at timestamptz, cancel_effective_date date, cancel_settlement text CHECK (cancel_settlement IN ('refund','credit')),
  version int NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((kind = 'trial') = (trial_id IS NOT NULL)));
CREATE INDEX ON subscriptions (owner_user_id); CREATE INDEX ON subscriptions (cook_id, status);

CREATE TABLE subscription_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id uuid NOT NULL REFERENCES subscriptions(id), period_no int NOT NULL CHECK (period_no >= 1),
  start_date date NOT NULL, end_date date NOT NULL CHECK (end_date >= start_date),
  price_per_meal_paise bigint NOT NULL CHECK (price_per_meal_paise >= 0),
  seat_days_scheduled int NOT NULL CHECK (seat_days_scheduled >= 0),
  total_paise bigint NOT NULL, credit_applied_paise bigint NOT NULL DEFAULT 0 CHECK (credit_applied_paise >= 0),
  amount_due_paise bigint NOT NULL CHECK (amount_due_paise >= 0),
  funded_paise bigint NOT NULL DEFAULT 0,               -- credit_applied + captured payment
  status text NOT NULL CHECK (status IN ('PENDING_PAYMENT','PAID','PAYMENT_EXPIRED','SETTLED')),
  payment_intent_id text, payment_id text UNIQUE, hold_expires_at timestamptz, settled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (subscription_id, period_no));
CREATE INDEX ON subscription_periods (status, hold_expires_at); CREATE INDEX ON subscription_periods (end_date, status);

CREATE TABLE subscription_seats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id uuid NOT NULL REFERENCES subscriptions(id), label text NOT NULL CHECK (length(label) BETWEEN 1 AND 40),
  member_user_id uuid, invite_phone_hash text, invite_expires_at timestamptz,
  diet text NOT NULL,                                    -- shared enum DietaryTag (veg|non_veg|egg|jain|no_onion_garlic)
  allergens text[] NOT NULL DEFAULT '{}',                -- shared enum Allergen
  notes text CHECK (length(notes) <= 200), default_address_id uuid NOT NULL,
  active boolean NOT NULL DEFAULT true, removed_at timestamptz, version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX ON subscription_seats (subscription_id, member_user_id) WHERE member_user_id IS NOT NULL AND active;

CREATE TABLE seat_days (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seat_id uuid NOT NULL REFERENCES subscription_seats(id), subscription_id uuid NOT NULL REFERENCES subscriptions(id),
  period_id uuid NOT NULL REFERENCES subscription_periods(id),
  delivery_date date NOT NULL, cook_id uuid NOT NULL, address_id uuid NOT NULL,   -- override or seat default
  address_overridden boolean NOT NULL DEFAULT false,
  status text NOT NULL CHECK (status IN ('SCHEDULED','SKIPPED','PAUSED','HOLIDAY','CANCELLED','ORDERED')),
  capacity_held boolean NOT NULL,
  late_skip boolean NOT NULL DEFAULT false, skip_reason text, order_id uuid UNIQUE,
  version int NOT NULL DEFAULT 1, updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (seat_id, delivery_date),
  CHECK (NOT (capacity_held AND status IN ('SKIPPED','PAUSED','HOLIDAY','CANCELLED','ORDERED'))));
CREATE INDEX ON seat_days (delivery_date, status); CREATE INDEX ON seat_days (cook_id, delivery_date);

CREATE TABLE subscription_pauses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), subscription_id uuid NOT NULL REFERENCES subscriptions(id),
  from_date date NOT NULL, to_date date, created_by uuid NOT NULL, resumed_from date,
  created_at timestamptz NOT NULL DEFAULT now(), CHECK (to_date IS NULL OR to_date >= from_date));
```

## 5. API
| Method | Path | Role | Request | Response | Errors |
|---|---|---|---|---|---|
| POST | /api/v1/subscriptions | customer | `{planId, startDate, trial?:bool, excludeUnavailableDates?:bool, seats:[{label, diet, allergens[], notes?, defaultAddressId}] (1..policy subscription.max_seats), deviceFingerprint, idempotencyKey}` | 201 `{subscription, period, seats, payment?:{intentId, amountPaise, clientSecret}, excludedDates[]}` | PLAN_NOT_FOUND, START_DATE_INVALID, CAPACITY_UNAVAILABLE{dates}, ADDRESS_NOT_SERVICEABLE, DIET_INCOMPATIBLE, TRIAL_NOT_ELIGIBLE{reason}, VALIDATION_ERROR |
| GET | /api/v1/subscriptions | customer | — | own (owner) + seats where member | — |
| GET | /api/v1/subscriptions/:id | customer, admin | `?from&to` | `{subscription, periods, seats, seatDays[], stats per seat, balances}` (member: own seat only, no balances) | NOT_FOUND, FORBIDDEN |
| POST | /api/v1/subscriptions/:id/renew | customer(owner) | `{idempotencyKey}` | 201 `{period, payment?}` | RENEWAL_EXISTS, CAPACITY_UNAVAILABLE, SUBSCRIPTION_NOT_ACTIVE, PLAN_INACTIVE |
| POST | /api/v1/subscriptions/:id/cancel | customer(owner), admin(ops) | `{settlement:'refund'|'credit', reason?}` | `{subscription, effectiveDate}` | ALREADY_CANCELLED |
| POST | /api/v1/subscriptions/:id/pause | customer(owner) | `{fromDate, toDate?}` | `{pause, affectedSeatDays}` | CUTOFF_PASSED, PAUSE_OVERLAP |
| POST | /api/v1/subscriptions/:id/resume | customer(owner) | `{fromDate}` | `{resumedDates[], unavailableDates[]}` | NOT_PAUSED, CUTOFF_PASSED |
| PATCH | /api/v1/subscriptions/:id/settings | customer(owner) | `{replacementOptOut}` | subscription | — |
| POST | /api/v1/subscriptions/:id/seats/:seatId/days/:date/skip | owner, seat member | `{reason?}` | `{seatDay, late}` | CUTOFF_PASSED, NOT_A_SCHEDULED_DAY, ALREADY_SKIPPED, ORDER_IN_PROGRESS |
| DELETE | /api/v1/subscriptions/:id/seats/:seatId/days/:date/skip | owner, seat member | — | seatDay | CUTOFF_PASSED, CAPACITY_UNAVAILABLE |
| PUT | /api/v1/subscriptions/:id/seats/:seatId/days/:date/address | owner, seat member | `{addressId}` (null = revert to default) | seatDay | CUTOFF_PASSED, ADDRESS_NOT_SERVICEABLE, ADDRESS_NOT_OWNED |
| PATCH | /api/v1/subscriptions/:id/seats/:seatId | owner, seat member | `{label?, diet?, allergens?, notes?, defaultAddressId?, version}` | seat | VERSION_CONFLICT, DIET_INCOMPATIBLE |
| POST | /api/v1/subscriptions/:id/seats/:seatId/invite | owner | `{phone}` | `{inviteExpiresAt}` | SEAT_OCCUPIED |
| POST | /api/v1/seats/:seatId/accept | customer (phone matches) | — | seat | INVITE_INVALID |
| POST | /api/v1/seats/:seatId/leave | seat member | — | 204 | — |
| DELETE | /api/v1/subscriptions/:id/seats/:seatId | owner | — | `{cancelledSeatDays}` | LAST_SEAT |
| GET | /api/v1/calendar/cutoffs | any auth | `?date` | `{date, workingDay, changeCutoffAt, lateSkipUntil}` | — |
| GET/POST/DELETE | /api/v1/admin/calendar/holidays[/:date] | admin(ops) | `{date, name}` | holiday + `{affectedSeatDays}` | HOLIDAY_AFTER_CUTOFF |

Payment confirmation arrives via the ledger gateway webhook (ledger module), not via this API.

## 6. Service interface
```ts
// Canonical: docs/contracts.md. Diet = shared DietaryTag (was 'veg'|'jain'|'eggetarian'|'nonveg').
export interface SeatDayView { id: string; seatId: string; subscriptionId: string; periodId: string; ownerUserId: string;
  memberUserId: string|null; seatLabel: string; deliveryDate: string; cookId: string; addressId: string;
  diet: DietaryTag; allergens: Allergen[]; notes: string|null; funding: 'prepaid'|'trial'; pricePerMealPaise: number;
  replacementOptOut: boolean; status: SeatDayStatus; version: number }
export function workingDays(from: string, to: string, tx?: Tx): Promise<string[]>;
export function isWorkingDay(date: string, tx?: Tx): Promise<boolean>;
export function getCutoffs(date: string): Promise<{ changeCutoffAt: Date; lateSkipUntil: Date }>;
/** after_commit handler of ledger `payment.captured`. */
export function onPaymentCaptured(e: { paymentId: string; gatewayPaymentId: string; customerId: string; subscriptionId: string; periodId: string; amountPaise: number }, tx: Tx): Promise<void>;
export function expirePaymentHolds(now: Date): Promise<number>;                       // job
/** Settlement is orchestrated by jobs/: listPeriodsToSettle → orders.getPeriodOrderStats → settlePeriod (was settleEndedPeriods; cycle break). */
export function listPeriodsToSettle(businessDate: string, tx?: Tx): Promise<Array<{ periodId: string; subscriptionId: string; endDate: string }>>;
export function settlePeriod(periodId: string, stats: { deliveredPaise: number; allTerminal: boolean }, tx: Tx): Promise<{ settled: boolean }>; // idempotent
/** Orders: seat-days to materialise for a date (optionally one cook). */
export function listSchedulableSeatDays(date: string, opts: { cookId?: string }, tx: Tx): Promise<SeatDayView[]>;
/** Orders: transfer capacity-hold ownership to the order. Conditional on status SCHEDULED. */
export function markOrdered(seatDayId: string, orderId: string, tx: Tx): Promise<boolean>;
export function getSeatDay(seatDayId: string, tx?: Tx): Promise<SeatDayView|null>;
export function getCookSchedule(cookId: string, date: string): Promise<SeatDayView[]>; // provisional board
export function getSubscriptionSummary(subscriptionId: string): Promise<{ ownerUserId: string; cookId: string; kind: 'paid'|'trial'; status: string; replacementOptOut: boolean }>;
export function countActive(date: string, tx?: Tx): Promise<{ subscriptions: number; seats: number }>;       // ops tiles
export function listForUser(userId: string, tx?: Tx): Promise<SubscriptionSummary[]>;                       // ops customer 360 (owner + member)
// hasPriorPaidSubscription / hasAnySubscription REMOVED: growth projects facts from events subscription.created / subscription.activated (cycle break).
```
Events added (docs/contracts.md §5): `subscription.created {subscriptionId, ownerUserId, cookId, kind}` (in_tx → growth); `subscription.activated` payload `{subscriptionId, ownerUserId, cookId, kind, periodId}`; `seat_day.changed {seatDayId, subscriptionId, orderId|null, change}` is emitted **in_tx** and replaces the direct `orders.applySeatDayChange` call (orders' handler may throw, e.g. ORDER_IN_PROGRESS, rolling back the change).

### 6.1 Dependencies (external functions assumed)
| Function | Used for |
|---|---|
| `menus.getPlan(planId)` → `Plan` (`dietaryTag`, `excludesAllergens`, `pricePerMealPaise`, `status`); `menus.getPlanPriceAt(planId, at)` | price lock |
| `menus.isPlanCompatible(plan, {diet, allergens})` (pure) → boolean | DIET_INCOMPATIBLE at subscribe/seat edit |
| `capacity.reserveMany({cookId, dates, qty:1, refType:'subscription_seat'\|'trial', refId: seatId}, tx)` (throws CAPACITY_EXHAUSTED{details.failures}); `capacity.release({refType, refId: seatId, date, reason}, tx)` / `releaseRange` | holds (ADR-03); ref kept for life, order owns it after `markOrdered` |
| `cooks.assertCookActive(cookId)`; `cooks.isAvailableOn(cookId, date)`; `cooks.servesLocation(cookId, point)` (point from `identity.getAddress`) | validation |
| `identity.getAddress(addressId)` / `assertAddressUsable(addressId, userId)`; `identity.hashPhone(phone)`; `identity.getUser(userId)` | ownership, invites |
| `ledger.createPaymentOrder({customerId, subscriptionId, periodId, amountPaise, idempotencyKey}, tx)` → `{paymentId, gatewayOrderId, gateway}` (ledger does no ownership check — we do) | advance payment |
| ledger webhook → `recordPayment` → event `payment.captured {…, periodId}` (after_commit) → `onPaymentCaptured` | activation |
| `ledger.customerBalances(customerId)`; `ledger.post(...)`; `ledger.requestRefund({customerId, amountPaise, source:'cancellation', reason, requestedBy, idempotencyKey}, tx)`; late-skip comp (Q3) = `ledger.post({kind:'compensation', idempotencyKey:'lateskip:'+orderId, entries:[platform:compensation_expense +a, cook:{id}:payable −a]})` | credit, settlement, Q3 |
| post-generation changes → in_tx event `seat_day.changed` (orders listens); settlement stats come from jobs/ (`orders.getPeriodOrderStats`) — **no direct orders calls** | cycle break |
| `growth.claimTrial(userId, {deviceFingerprint, addressId}, tx)` → `{trialId, trialMeals}` | trial |
| `policy.get(key, at?)`, `audit.write(entry, tx)`, `clock.now()`, `events.emit(name, payload, tx?)/on` (core) | — |
| `notifications.notify(userId, {type, title, body, entityType?, entityId?}, tx)` | §7 |

## 7. Events / notifications / alerts emitted
| Event / notify | When | To |
|---|---|---|
| `subscription.activated` / notify `SUBSCRIPTION_ACTIVE` | payment captured / trial created | owner; cook (`NEW_SUBSCRIBER`, no PII beyond first names) |
| `subscription.payment_expired` | hold expired | owner |
| `seat_day.changed` {seatDayId, change} | skip/unskip/pause/resume/address/prefs | orders (board change flag); cook notify only if after board viewed |
| notify `LATE_SKIP` | late skip | cook |
| `subscription.cancelled` | cancel | owner, members, cook |
| notify `SEAT_INVITE` | invite | invitee (if registered) |
| notify `RENEWAL_DUE` | 3rd last working day of period (SUB-Q6) | owner |

## 8. Validations
- Dates `YYYY-MM-DD`, working day, ≤ `subscription.max_advance_days` (SUB-Q7) ahead. `seats` 1..`subscription.max_seats`; trial ⇒ exactly 1 seat. `allergens` ⊂ shared enum, deduped. Phone E.164 (+91). `idempotencyKey` uuid; repeat with same key returns original 201 body.
- Optimistic `version` on seat edits; seat-day updates are conditional `UPDATE … WHERE id=$1 AND status=$expected`.

## 9. Error handling
| Code | HTTP | | Code | HTTP |
|---|---|---|---|---|
| VALIDATION_ERROR | 400 | | CUTOFF_PASSED | 409 |
| START_DATE_INVALID | 400 | | CAPACITY_UNAVAILABLE | 409 |
| FORBIDDEN | 403 | | VERSION_CONFLICT | 409 |
| NOT_FOUND / PLAN_NOT_FOUND | 404 | | ALREADY_SKIPPED / ALREADY_CANCELLED / RENEWAL_EXISTS / PAUSE_OVERLAP / SEAT_OCCUPIED / LAST_SEAT / ORDER_IN_PROGRESS / HOLIDAY_AFTER_CUTOFF | 409 |
| ADDRESS_NOT_SERVICEABLE / ADDRESS_NOT_OWNED / DIET_INCOMPATIBLE / NOT_A_SCHEDULED_DAY / NOT_PAUSED / INVITE_INVALID | 422 | | TRIAL_NOT_ELIGIBLE | 403 |
| SUBSCRIPTION_NOT_ACTIVE / PLAN_INACTIVE | 409 | | | |

## 10. Permissions
| Action | Rule |
|---|---|
| create, renew, cancel, pause, resume, settings, invite, remove seat | `customer` AND `owner_user_id = req.user.id`; cancel also `admin` scope `ops` (audited) |
| skip/unskip/address/seat edit | owner, or `member_user_id = req.user.id` for that seat only |
| read subscription | owner (full), member (own seat + seat-days, no balances/payments), admin |
| holidays | `admin` scope `ops`, audited |
| Cook/rider | no access to this API (cook board via orders) |

## 11. Edge cases
- Payment captured after hold expiry → re-attempt reserve; success → ACTIVE; failure → PAYMENT_EXPIRED, captured amount stays in prepaid, settlement per Q4 immediately; owner + ops notified.
- Duplicate `payment.captured` → no-op (`payment_id` UNIQUE, period status check).
- Two concurrent subscribes for the last slot → exactly one succeeds (ADR-03).
- Skip after order generated (pre late cutoff) → in_tx event `seat_day.changed` → orders handler → order SKIPPED, order releases capacity. Skip when order already PREPARING+ → ORDER_IN_PROGRESS.
- Allergen added after cutoff → propagated to order snapshot; orders re-checks compatibility (may trigger reallocation).
- Member leaves: seat stays, owner keeps paying until removed. Member's address used as override → reverts to seat default for future changeable days.
- Holiday added on a date with paid seat-days → HOLIDAY, released, settles as unused (Q4).
- New open questions: **SUB-Q1** period = calendar month from start date? **SUB-Q2** add seats mid-period? **SUB-Q3** who funds late-skip cook compensation if `late_skip.cook_compensation_pct>0`? **SUB-Q4** does pause extend the period? **SUB-Q5** holiday removed → re-schedule meals? **SUB-Q6** auto-renew vs manual, reminder timing (`renewal.reminder_working_days`=3)? **SUB-Q7** `subscription.payment_hold_minutes` (15), `subscription.max_seats` (6), `subscription.max_advance_days` (30) — placeholders. Also: interpretation of Q2's "14 h" as before delivery window start (gives the documented 22:00) needs confirmation.

## 12. Acceptance criteria
- SUB-AC-1 Given cook capacity 10/date and 0 allocated, When a customer subscribes 2 seats for a period with 22 working days, Then 44 seat-days SCHEDULED with `capacity_held`, allocated = 2 on each of the 22 dates, amount due = 44 × price.
- SUB-AC-2 Given allocated 9/10 on one date in the period, When subscribing 2 seats, Then 409 CAPACITY_UNAVAILABLE with that date and no capacity changed on any date.
- SUB-AC-3 Given a PENDING_PAYMENT period, When `payment.captured` arrives, Then subscription ACTIVE, period PAID, funded = amount, prepaid balance increased (by ledger) and no revenue posted.
- SUB-AC-4 Given hold expired unpaid, When the expiry job runs, Then capacity released for all dates and status PAYMENT_EXPIRED.
- SUB-AC-5 Given now < changeCutoffAt(D), When seat skips D, Then seat-day SKIPPED, allocated −1, no ledger charge for D ever.
- SUB-AC-6 Given changeCutoffAt(D) < now < lateSkipUntil(D), When seat skips, Then order SKIPPED, `late=true`, cook notified, not charged; after lateSkipUntil → 409 CUTOFF_PASSED.
- SUB-AC-7 Given an active period at price P, When cook changes plan price to P', Then remaining seat-days bill P; renewal period bills P'.
- SUB-AC-8 Given pause D1..D5 then resume from D3 where D4 has no capacity, Then D3, D5 SCHEDULED, D4 stays PAUSED and returned in `unavailableDates`.
- SUB-AC-9 Given period ended with 3 undelivered seat-days, When settlement runs with `balance.period_end_action=credit`, Then 3×P moved prepaid→credit once (idempotent on rerun).
- SUB-AC-10 Given a member of seat A, When they skip a day of seat B or read balances, Then 403.
