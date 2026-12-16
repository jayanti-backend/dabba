# Containers — Specification
Requirements covered: RID-07, ADM-01 (missing containers), ADM-06 (missing-container alert), NFR-05
Open questions touched: Q15, Q21 (+ new NQ-C1..C4, see §11)

## 1. Purpose
Accountability ledger of steel-box (dabba) **movements** — not money. Every box movement between kitchen, rider and customer is an append-only row; holdings are derived. A daily job detects boxes held by a customer longer than policy `container.missing_after_days` (Q15) and raises ops alerts. No deposit or charge exists (Q15 default: tracking only).

## 2. Functional requirements
| ID | Requirement | Req |
|----|-------------|-----|
| CON-FR-1 | Record movements: `dispatched_from_kitchen` (cook→rider), `delivered_to_customer` (rider→customer), `returned_from_customer` (customer→rider), `returned_to_kitchen` (rider→cook). Recorded from rider sync (delivery) in the same tx. | RID-07 |
| CON-FR-2 | Ops corrections: `adjustment` (signed, any holder) and `written_off` (declares boxes lost), with mandatory reason; audited. | RID-07, ADM-07 |
| CON-FR-3 | Holdings per (cook, customer), per (cook, rider), per cook totals (at kitchen unknown, out = with riders + customers). | RID-07 |
| CON-FR-4 | Missing detection: oldest unreturned boxes (FIFO) older than `container.missing_after_days` ⇒ missing case + alert + customer reminder. Auto-resolve when returned. | ADM-06, Q15 |
| CON-FR-5 | Views: customer "boxes with me", cook "my boxes out", admin list + missing cases; dashboard summary. | ADM-01 |

## 3. Business rules
| ID | Rule |
|----|------|
| CON-BR-1 | Boxes are accounted **per owning cook** (`cook_id` on every movement = kitchen the box came from/returns to). Whether boxes are cook-owned or a platform pool is open (NQ-C2); the model also works for a pool by treating `cook_id` as "issuing kitchen". |
| CON-BR-2 | Holder deltas: dispatched: rider +n; delivered: rider −n, customer +n; returned_from_customer: customer −n, rider +n; returned_to_kitchen: rider −n; written_off: holder −n; adjustment: holder ±n. |
| CON-BR-3 | Holdings may never go negative for a customer (reject `HOLDING_NEGATIVE` on `returned_from_customer`/`written_off`/adjustment). Rider holding may transiently go negative due to out-of-order sync; such movements are accepted and flagged `rider_negative` (shown to ops), not rejected — rider actions are facts already done offline. |
| CON-BR-4 | Missing = customer-held units whose FIFO delivery `occurred_at` < `now − container.missing_after_days` (Q15, default 3). Day semantics (calendar vs working days) NQ-C3; default calendar days in Asia/Kolkata. |
| CON-BR-5 | One open missing case per (customer, cook); count/oldest updated on each detection run; resolved automatically when missing count reaches 0, or by ops write-off. |
| CON-BR-6 | No money: containers never calls ledger. Any future deposit/charge (Q15) would be a ledger posting triggered by a write-off; out of MVP scope. |
| CON-BR-7 | Movements are immutable (UPDATE/DELETE rejected by trigger); corrections are new `adjustment` rows referencing `corrects_id`. |
| CON-BR-8 | Idempotency: `source_action_id` (rider sync `action_id`) + `kind` unique ⇒ replays never double-count. Admin movements use client `idempotency_key`. |
| CON-BR-9 | Default boxes per meal for prefill: `container.per_meal_default` (NQ-C1, default 1). |

## 4. Data model
```sql
CREATE TABLE container_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('dispatched_from_kitchen','delivered_to_customer','returned_from_customer',
                                     'returned_to_kitchen','written_off','adjustment')),
  cook_id uuid NOT NULL REFERENCES cooks(id),
  customer_id uuid REFERENCES users(id),
  rider_id uuid REFERENCES riders(id),
  order_id uuid REFERENCES meal_orders(id),
  holder text CHECK (holder IN ('customer','rider')),          -- for written_off/adjustment only
  quantity integer NOT NULL CHECK (quantity <> 0 AND abs(quantity) <= 50),
  occurred_at timestamptz NOT NULL,                             -- effective time (delivery skew-corrected)
  received_at timestamptz NOT NULL DEFAULT now(),
  source_action_id uuid, idempotency_key text,
  reason text CHECK (char_length(reason) <= 300),
  corrects_id uuid REFERENCES container_movements(id),
  flags text[] NOT NULL DEFAULT '{}',
  recorded_by uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (kind = 'adjustment' OR quantity > 0),
  CHECK (kind NOT IN ('delivered_to_customer','returned_from_customer') OR (customer_id IS NOT NULL AND rider_id IS NOT NULL)),
  CHECK (kind NOT IN ('dispatched_from_kitchen','returned_to_kitchen') OR rider_id IS NOT NULL),
  CHECK (kind NOT IN ('written_off','adjustment') OR (holder IS NOT NULL AND reason IS NOT NULL)),
  CHECK (holder IS DISTINCT FROM 'customer' OR customer_id IS NOT NULL),
  CHECK (holder IS DISTINCT FROM 'rider' OR rider_id IS NOT NULL));
CREATE UNIQUE INDEX ux_cm_action ON container_movements(source_action_id, kind) WHERE source_action_id IS NOT NULL;
CREATE UNIQUE INDEX ux_cm_idem ON container_movements(idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX ix_cm_customer ON container_movements(customer_id, cook_id, occurred_at);
CREATE INDEX ix_cm_rider ON container_movements(rider_id, occurred_at);
CREATE INDEX ix_cm_cook ON container_movements(cook_id, occurred_at);
-- trigger container_movements_immutable: BEFORE UPDATE OR DELETE → RAISE EXCEPTION

CREATE VIEW container_customer_holdings AS
SELECT customer_id, cook_id,
  SUM(CASE kind WHEN 'delivered_to_customer' THEN quantity WHEN 'returned_from_customer' THEN -quantity
       WHEN 'written_off' THEN CASE WHEN holder='customer' THEN -quantity ELSE 0 END
       WHEN 'adjustment' THEN CASE WHEN holder='customer' THEN quantity ELSE 0 END ELSE 0 END)::int AS held
FROM container_movements WHERE customer_id IS NOT NULL GROUP BY customer_id, cook_id;
-- container_rider_holdings: analogous per (rider_id, cook_id) using CON-BR-2 deltas.

CREATE TABLE container_missing_cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL, cook_id uuid NOT NULL,
  missing_count integer NOT NULL CHECK (missing_count >= 0),
  oldest_delivered_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','written_off')),
  detected_on date NOT NULL, last_checked_on date NOT NULL,
  resolved_at timestamptz, resolved_by uuid, resolution_note text,
  created_at timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX ux_cmc_open ON container_missing_cases(customer_id, cook_id) WHERE status = 'open';
```

## 5. API
| Method & path | Role | Request | Response | Errors |
|---|---|---|---|---|
| GET /customer/containers | customer | — | `[{cookId, kitchenName, held, missing, oldestDeliveredAt}]` | — |
| GET /cook/containers | cook | — | `{withCustomers, withRiders, missing, byCustomer:[{customerFirstName, held, missing}]}` | — |
| GET /admin/containers/holdings?cookId&customerId&riderId | admin ops | — | Holding[] | — |
| GET /admin/containers/movements?cookId&customerId&riderId&from&to&cursor | admin ops | limit ≤ 200 | `{items: Movement[], nextCursor}` | — |
| GET /admin/containers/missing?status=open | admin ops | — | MissingCase[] | — |
| POST /admin/containers/movements | admin ops | `{kind:'adjustment'\|'written_off', cookId, holder:'customer'\|'rider', customerId?, riderId?, quantity: int (≠0; >0 for written_off), reason: 5..300, idempotencyKey: 8..64, correctsId?}` | 201 Movement | HOLDING_NEGATIVE, VALIDATION_FAILED |
| POST /admin/containers/missing/:id/resolve | admin ops | `{action:'write_off'\|'close', note}` | MissingCase | CASE_NOT_OPEN |
| POST /admin/jobs/containers-missing | admin ops | `{date?}` | JobRun (see ops spec) | — |

Cook view shows customer first name only (NFR-03).

## 6. Service interface
```ts
type MovementKind = 'dispatched_from_kitchen'|'delivered_to_customer'|'returned_from_customer'|'returned_to_kitchen'|'written_off'|'adjustment';
export interface RecordMovementInput {
  kind: MovementKind; cookId: string; quantity: number; occurredAt: Date; recordedBy: string;
  customerId?: string; riderId?: string; orderId?: string; holder?: 'customer'|'rider';
  sourceActionId?: string; idempotencyKey?: string; reason?: string; correctsId?: string; flags?: string[];
}
export function recordMovement(input: RecordMovementInput, tx: Tx): Promise<{ movement: Movement; replay: boolean }>;
export function getCustomerHoldings(customerId: string): Promise<CustomerHolding[]>;
export function getCookSummary(cookId: string): Promise<CookContainerSummary>;
export function getRiderHoldings(riderId: string): Promise<{ cookId: string; held: number }[]>;
export function detectMissing(date: string, now: Date): Promise<{ opened: number; updated: number; resolved: number }>;
export function missingSummary(): Promise<{ openCases: number; missingBoxes: number }>;
export function resolveMissingCase(caseId: string, action: 'write_off'|'close', note: string, actor: Actor): Promise<MissingCase>;
```
### Dependencies
| Function | Used for |
|---|---|
| `cooks.getKitchenPickupInfo(cookIds)` | kitchen name in views |
| `identity.getCookSafeCustomerViews(userIds)` (cook views) / `identity.getUsers(userIds)` (admin views) — was `getDisplayNames` | customer first name |
| `notifications.raiseAlert` (type `missing_containers`; `rider_negative` → `missing_containers` + `details.subtype`), `notifications.resolveByDedupeKey(key, null, 'auto', tx)`, `notifications.notify` | missing alerts, customer reminder |
| `policy.get('container.missing_after_days')`, `policy.get('container.per_meal_default')`, `audit.write`, `clock.now()` | core |
Called by: `delivery` (recordMovement inside sync tx), `ops` (detectMissing job, missingSummary).

## 7. Events / notifications / alerts emitted
| Trigger | Output |
|---|---|
| Missing case opened / count increased | alert `missing_containers` severity `warning` (≥ 2× threshold age ⇒ `critical`), dedupe `containers:{customerId}:{cookId}` |
| Missing case opened | `notify(customer, 'containers_return_reminder', {cookId, count})` (once per case; repeat cadence NQ-C4) |
| Case resolved (auto or ops) | `resolveAlert('containers:{customerId}:{cookId}')` |
| Movement flagged `rider_negative` | alert `delivery_exception` severity `info`, dedupe `containers-rider:{riderId}:{date}` |

## 8. Validations
`quantity` integer, 1..50 (adjustment −50..50, ≠0); `reason` required for written_off/adjustment; `customerId` required when holder=customer; `occurredAt` ≤ `received_at + 5 min`; `correctsId` must exist and share `cook_id`.

## 9. Error handling
| Code | HTTP | When |
|---|---|---|
| VALIDATION_FAILED | 400 | schema/check failure |
| HOLDING_NEGATIVE | 409 | customer holding would drop below 0 |
| CASE_NOT_OPEN | 409 | resolve on resolved/written_off case |
| NOT_FOUND | 404 | case/movement/cook not visible |
| IDEMPOTENCY_CONFLICT | 409 | same idempotencyKey, different body |

From `recordMovement` inside rider sync, HOLDING_NEGATIVE on `returned_from_customer` is **not** fatal to the delivery action: the movement is recorded with quantity capped to holding and flag `over_return`, alert `delivery_exception` info (rider physically has the boxes; customer may hold boxes from a previous cook record error).

## 10. Permissions
| Endpoint | Rule |
|---|---|
| GET /customer/containers | role customer; `customer_id = req.user.id` |
| GET /cook/containers | role cook; `cook_id` = caller's cook profile |
| /admin/containers/* | role admin, scope `ops`; mutations audited (same tx) |
| recordMovement | service-only (no public endpoint for rider; rider writes via delivery sync) |

## 11. Edge cases
- Rider sync replay ⇒ unique `(source_action_id, kind)` ⇒ `replay: true`, no double count.
- Customer returns more boxes than held ⇒ capped + `over_return` flag (see §9).
- Return of boxes for cook A collected on cook B's route day ⇒ movement keeps `cook_id` = A (rider selects owning kitchen; default = order's cook).
- Customer churns while holding boxes ⇒ case stays open until returned/written-off; no charge (Q15).
- Replacement cook delivered (fulfilment) ⇒ boxes belong to replacement cook's kitchen.
- Clock skew ⇒ `occurred_at` is delivery's skew-corrected `effective_at`.
- Detection job rerun same date ⇒ idempotent (same case updated, alert dedupe increments occurrences only if count changed).
- New open questions: **NQ-C1** boxes per meal default; **NQ-C2** box ownership (cook vs platform pool) and who confirms kitchen receipt (cook confirm step?); **NQ-C3** missing-days calendar vs working days, paused subscriptions; **NQ-C4** reminder cadence and whether write-off ever triggers a charge/deposit (Q15).

## 12. Acceptance criteria
| ID | Given / When / Then |
|---|---|
| CON-AC-1 | Given a pickup with 2 boxes, when recorded, then rider holding for that cook +2 and movement `dispatched_from_kitchen` exists. |
| CON-AC-2 | Given delivered 2 & collected 1, then customer holding = previous + 2 − 1. |
| CON-AC-3 | Given same `source_action_id` recorded twice, then exactly one movement and holdings unchanged on replay. |
| CON-AC-4 | Given customer held 1 box delivered `missing_after_days + 1` days ago, when `detectMissing` runs, then one open case and one `missing_containers` alert. |
| CON-AC-5 | Given an open case, when the box is returned and detection reruns, then case `resolved` and alert resolved. |
| CON-AC-6 | Given policy changed to 5 days, when detection runs, then the new value is used without deploy. |
| CON-AC-7 | Given any movement, when UPDATE/DELETE is attempted, then DB rejects it. |
| CON-AC-8 | Given ops write-off without reason or exceeding holding, then 400 / 409; valid write-off is audited and resolves the case. |
