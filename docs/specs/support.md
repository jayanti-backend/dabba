# Support — Specification
Requirements covered: CUS-14, CUS-15, FIN-05, FIN-06, ADM-03, ADM-05, ADM-06, ADM-07, FAIR-01, COK-09, NFR-05
Open questions touched: Q8, Q9, Q12, Q13, Q14, Q19, Q20 (+ new SQ-1..SQ-6 at end)

## 1. Purpose
Ratings per delivered meal (feeding the Bayesian cook rating, ADR-13) and complaints (late / wrong / missing / allergen / quality / other) with evidence, an explainable responsibility-attribution algorithm from delivery timestamps, policy-driven compensation posted through the ledger, and audited ops overrides (T14 "whoever did the mistake should bear the cost").

## 2. Functional requirements
| ID | Requirement | Req |
|----|-------------|-----|
| SUP-FR-1 | Seat user of a DELIVERED order rates it 1–5 (+ optional comment) exactly once, within `rating.window_days` (SQ-1). | CUS-14 |
| SUP-FR-2 | `getCookRatingStats(cookId)` returns n, Σ, Bayesian average `(C·m + Σr)/(m+n)` with C, m from policy (Q20). | FAIR-01 |
| SUP-FR-3 | Customer files a complaint on own order with type, description, evidence refs; one open complaint per (order, type). | CUS-15 |
| SUP-FR-4 | Status workflow `OPEN → UNDER_REVIEW → RESOLVED | REJECTED`, all transitions recorded in `complaint_events`. | ADM-05 |
| SUP-FR-5 | On filing, system runs `attribute()` → `attributed_party ∈ kitchen|rider|platform|customer|undetermined`, `substantiated`, machine-readable `explanation`. | FIN-06 |
| SUP-FR-6 | Compensation computed per Q8 matrix and posted once via `ledger.postCustomerCredit` to payer's credit, cost charged per Q9/Q14. | FIN-05, FIN-06 |
| SUP-FR-7 | Ops override attribution (party, reason, audited); ledger cost moved (`ledger.moveCost`) or compensation posted/reversed accordingly. | ADM-07, Q9 |
| SUP-FR-8 | `allergen_breach` raises a critical ops alert immediately and is never auto-resolved. | ADM-06, T6 |
| SUP-FR-9 | Cook sees complaints/ratings for own kitchen without customer PII; customer sees own complaint history and compensation. | CUS-15, COK-09, NFR-03 |

## 3. Business rules
| ID | Rule | Policy key / Q |
|----|------|----------------|
| SUP-BR-1 | Rating only if `order.status = 'DELIVERED'`, rater = `order.seatUserId`, once per order (immutable). | — |
| SUP-BR-2 | Bayesian prior `ranking.rating_prior_c` (4.0), `ranking.rating_prior_m` (10). | Q20 |
| SUP-BR-3 | Complaint allowed by seat user or payer (Q13) within `complaint.window_hours` (SQ-2) of `deliveredAt` / promised window end. Allowed statuses: all types on DELIVERED; type `missing` also on DELIVERY_FAILED (SQ-3). | Q13 |
| SUP-BR-4 | Compensation % of `order.customerPricePaise`, `floor()`: missing `compensation.missing_pct` (100), allergen `compensation.allergen_breach_pct` (100), wrong `compensation.wrong_item_pct` (50), late `compensation.late_pct` (25). `quality`/`other`: no Q8 value → `compensation.quality_pct`/`compensation.other_pct` = 0 (SQ-4). Missing on a non-charged order (DELIVERY_FAILED): 0 until SQ-3 answered. | Q8 |
| SUP-BR-5 | Late = `deliveredAt > promisedWindowEnd + sla.late_minutes` (30). | Q8, Q12 |
| SUP-BR-6 | Credit goes to `customer:{payerCustomerId}:credit` (never cash). | Q8, Q13 |
| SUP-BR-7 | Cost party when `compensation.charge_party = true`: kitchen → `{cook, cookId = order.cookId}` (cook who actually prepared, incl. replacement); rider → `platform:rider_fault_expense` (Q14); platform/undetermined → `platform:compensation_expense`. When false → always `platform:compensation_expense`. | Q9, Q14 |
| SUP-BR-8 | Auto-post compensation when `substantiated = true` and party ≠ customer. Undetermined but substantiated → posted to platform, complaint stays UNDER_REVIEW (Q9 "platform absorbs, ops reviews"). Not substantiated → no auto-post; UNDER_REVIEW. Customer party → amount 0. | Q9 |
| SUP-BR-9 | Exactly one compensation per complaint: `complaint_compensations.complaint_id` UNIQUE + ledger key `comp:{complaintId}`. Re-attribution moves cost with key `comp-move:{complaintId}:{attributionVersion}`; amount never changes after posting (SQ-5). | — |
| SUP-BR-10 | One compensation per order across complaint types: if an order already has a posted compensation, a further complaint pays only `max(0, newAmount − alreadyPaid)` (prevents late+missing stacking above 100%). | Q8 (SQ-6) |
| SUP-BR-11 | Override requires reason ≥ 10 chars, scope `ops`; writes `audit_log` + new `complaint_attributions` row (versioned; latest = current). | ADM-07 |
| SUP-BR-12 | Override to `customer` after posting → reverse compensation via `ledger.reverse` only if payer credit ≥ amount; else `COMPENSATION_CONSUMED` and ops must resolve manually. | FIN-09 |

### Attribution algorithm (`attribute(complaint)`, pure function over `delivery.getTimeline` + `orders.get`)
Inputs: `pickupSlotStart/End`, `promisedWindowStart/End`, `readyAt?`, `pickedAt?`, `deliveredAt?`, `failure? {reason}`, `pickupReports[] {kind:'missing'|'incorrect'|'damaged', at}`, `reallocatedAt?`, `proofType?`. `g = attribution.grace_minutes` (SQ-2, 10), `L = sla.late_minutes`.

| Type | Condition (first match wins) | Party | Substantiated |
|------|------------------------------|-------|---------------|
| late | `deliveredAt ≤ promisedWindowEnd + L` | undetermined | false (`NOT_LATE`) |
| late | any of readyAt/pickedAt/deliveredAt missing | undetermined | true (`MISSING_TIMESTAMPS`) |
| late | *definitions (not a match):* K = `readyAt > pickupSlotEnd + g`; R = `pickedAt > max(readyAt, pickupSlotEnd) + g` OR (`pickedAt ≤ pickupSlotEnd + g` AND ¬K) — i.e. rider picked late, or picked on time from an on-time kitchen and still delivered late | — | — |
| late | K ∧ ¬R and `reallocatedAt` on service date after `pickupSlotStart − 2h` (SQ-2) | platform (`SHORT_NOTICE_REALLOCATION`) | true |
| late | K ∧ ¬R | kitchen (`READY_LATE`) | true |
| late | ¬K ∧ R | rider (`PICKUP_OR_TRANSIT_LATE`) | true |
| late | K ∧ R | undetermined (`BOTH_LATE`) | true |
| late | ¬K ∧ ¬R (both within grace, delay unexplained) | undetermined (`WITHIN_GRACE`) | true |
| missing | pickupReport `missing` exists | kitchen (`RIDER_REPORTED_MISSING_AT_PICKUP`) | true |
| missing | `failure.reason ∈ {customer_unavailable, refused}` | customer | false |
| missing | `pickedAt` set, no `deliveredAt` | rider (`PICKED_NOT_DELIVERED`) | true |
| missing | `deliveredAt` with proof (Q19) | undetermined (`PROOF_CONFLICT`) | false |
| wrong_item | pickupReport `incorrect` exists | kitchen (`RIDER_REPORTED_INCORRECT`) | true |
| wrong_item | otherwise | undetermined (`NO_PICKUP_EVIDENCE`) | true |
| allergen_breach | always | undetermined (`ALLERGEN_REQUIRES_REVIEW`) | true |
| quality / other | always | undetermined (`MANUAL_REVIEW`) | false |

`explanation` jsonb: `{ ruleCode, facts: { readyAt, pickupSlotEnd, pickedAt, deliveredAt, promisedWindowEnd, lateByMinutes, kitchenLateByMinutes, riderLateByMinutes, pickupReports }, policy: { graceMinutes, lateMinutes, versions } }`; rendered to customer as a plain sentence without rider/cook identity.

## 4. Data model
```sql
CREATE TABLE ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE, cook_id uuid NOT NULL, rater_user_id uuid NOT NULL,
  stars smallint NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment text CHECK (length(comment) <= 500),
  created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ix_ratings_cook ON ratings(cook_id, created_at DESC);

CREATE TABLE complaints (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL, cook_id uuid NOT NULL, payer_customer_id uuid NOT NULL, reporter_user_id uuid NOT NULL,
  type text NOT NULL CHECK (type IN ('late','wrong_item','missing','allergen_breach','quality','other')),
  description text NOT NULL CHECK (length(description) BETWEEN 1 AND 2000),
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','UNDER_REVIEW','RESOLVED','REJECTED')),
  severity text NOT NULL CHECK (severity IN ('normal','critical')),
  resolution_note text, resolved_by uuid, resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX ux_complaint_order_type ON complaints(order_id, type) WHERE status <> 'REJECTED';
CREATE INDEX ix_complaints_status ON complaints(status, severity, created_at);

CREATE TABLE complaint_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), complaint_id uuid NOT NULL REFERENCES complaints(id),
  kind text NOT NULL CHECK (kind IN ('photo_ref','text','system_timeline')),
  ref text NOT NULL CHECK (length(ref) <= 2000), added_by uuid, created_at timestamptz NOT NULL DEFAULT now());

CREATE TABLE complaint_attributions (          -- append-only, version 1 = system
  complaint_id uuid NOT NULL REFERENCES complaints(id), version int NOT NULL,
  party text NOT NULL CHECK (party IN ('kitchen','rider','platform','customer','undetermined')),
  substantiated boolean NOT NULL, explanation jsonb NOT NULL,
  source text NOT NULL CHECK (source IN ('system','ops_override')),
  reason text, actor_id uuid, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (complaint_id, version),
  CHECK (source = 'system' OR (reason IS NOT NULL AND length(reason) >= 10 AND actor_id IS NOT NULL)));

CREATE TABLE complaint_compensations (
  complaint_id uuid PRIMARY KEY REFERENCES complaints(id), order_id uuid NOT NULL,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  charge_party text NOT NULL,                 -- 'cook:{id}' | 'platform:compensation_expense' | 'platform:rider_fault_expense'
  ledger_txn_id uuid NOT NULL, reversed_txn_id uuid,
  policy_snapshot jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ix_comp_order ON complaint_compensations(order_id);

CREATE TABLE complaint_events (id bigserial PRIMARY KEY, complaint_id uuid NOT NULL REFERENCES complaints(id),
  from_status text, to_status text NOT NULL, actor_id uuid, note text, at timestamptz NOT NULL DEFAULT now());
```

## 5. API (prefix `/api/v1`)
| Method | Path | Role | Request | Response | Errors |
|--------|------|------|---------|----------|--------|
| POST | /orders/:orderId/rating | customer | `{stars 1..5 int, comment? ≤500}` | `Rating` 201 | ORDER_NOT_DELIVERED, ALREADY_RATED, RATING_WINDOW_CLOSED, NOT_FOUND |
| GET | /cooks/:cookId/rating | any auth | — | `{count, average, bayesian}` | NOT_FOUND |
| POST | /complaints | customer | `{orderId, type, description, evidence?: [{kind:'photo_ref'|'text', ref}] ≤5}` | `{complaint, attribution (customer view), compensationPaise}` 201 | COMPLAINT_NOT_ALLOWED, COMPLAINT_WINDOW_CLOSED, DUPLICATE_COMPLAINT |
| GET | /complaints/me | customer | `?status` | `Complaint[]` | |
| GET | /complaints/:id | customer (own) / admin:ops | — | complaint + evidence + attribution + compensation | NOT_FOUND |
| POST | /complaints/:id/evidence | customer (own) | `{kind, ref}` | `Evidence` | COMPLAINT_CLOSED, EVIDENCE_LIMIT |
| GET | /cook/complaints, /cook/ratings | cook | `?from&to` | own kitchen only, no customer PII | |
| GET | /admin/complaints | admin:ops | `?status&type&severity&party&from&to` | paged list | |
| POST | /admin/complaints/:id/attribution | admin:ops | `{party, substantiated, reason ≥10}` | `{attribution, ledgerEffect}` | COMPLAINT_CLOSED, COMPENSATION_CONSUMED |
| POST | /admin/complaints/:id/resolve | admin:ops | `{note}` | `Complaint` | INVALID_TRANSITION |
| POST | /admin/complaints/:id/reject | admin:ops | `{reason ≥10}` | `Complaint` | INVALID_TRANSITION, COMPENSATION_POSTED |

## 6. Service interface
```ts
type Party = 'kitchen'|'rider'|'platform'|'customer'|'undetermined';
export const support = {
  rate(i: { orderId: string; userId: string; stars: 1|2|3|4|5; comment?: string }): Promise<Rating>,
  getCookRatingStats(cookId: string): Promise<{ count: number; sum: number; average: number|null; bayesian: number }>,
  getCookRatingStatsBulk(cookIds: string[], tx?: Tx): Promise<Map<string, { count: number; sum: number }>>,  // raw; discovery applies Bayesian (was {count,bayesian})
  listComplaints(f: { status?: ComplaintStatus[]; customerId?: string; cookId?: string; from?: string; to?: string; cursor?: string }): Promise<{ items: ComplaintView[]; nextCursor: string|null }>, // ops
  fileComplaint(i: { orderId: string; userId: string; type: ComplaintType; description: string; evidence?: EvidenceInput[] }): Promise<ComplaintView>,
  attribute(order: OrderInfo, timeline: DeliveryTimeline, type: ComplaintType, policy: AttributionPolicy):
    { party: Party; substantiated: boolean; explanation: Explanation },            // pure, no I/O
  computeCompensation(type: ComplaintType, party: Party, substantiated: boolean, order: OrderInfo, alreadyPaidPaise: number):
    Promise<{ amountPaise: number; chargeTo: CostParty | null }>,
  overrideAttribution(complaintId: string, i: { party: Party; substantiated: boolean; reason: string; actorId: string }): Promise<AttributionResult>,
  resolve(complaintId: string, i: { note: string; actorId: string }): Promise<Complaint>,
  reject(complaintId: string, i: { reason: string; actorId: string }): Promise<Complaint>,
  countOpenComplaints(filter?: { severity?: 'critical' }): Promise<number>,               // ops dashboard
  getReliabilitySignals(cookId: string, from: string, to: string): Promise<{ kitchenFaultCount: number }>, // fulfilment ranking
};
```

### Dependencies (external functions assumed)
| Function | Used for |
|----------|----------|
| `orders.getOrder(orderId) → OrderView` (mapping: serviceDate→`deliveryDate`, seatUserId→`memberUserId`, payerCustomerId→`payerUserId`, customerPricePaise→`billedPricePaise`, reallocated ⇔ `cookId !== originalCookId`, `deliveredAt`). Support must NOT call fulfilment (cycle) | eligibility, price, payer |
| `delivery.getTimeline(orderId) → DeliveryTimeline` (fields in §3) | attribution |
| `ledger.postCustomerCredit({ customerId, amountPaise, kind:'compensation', chargeTo, idempotencyKey, memo, refs:{orderId, complaintId} }, tx)` | compensation |
| `ledger.moveCost({ from, to, amountPaise, idempotencyKey, memo, refs, createdBy }, tx)` | re-attribution |
| `ledger.reverse(txnId, { reason, actorId }, tx)`, `ledger.customerBalances(customerId)` | override to customer |
| `policy.get<T>(key, at?)` | Q8/Q9/Q20 keys, SQ keys |
| `notifications.raiseAlert({ type, severity, entityType, entityId, message, details })` (types `allergen_breach`, `complaint` + `details.subtype`) | allergen, review queue |
| `notifications.notify(userId, { type, title, body, entityType?, entityId? })` | customer/cook updates |
| `audit.write(entry, tx)`, `db.tx`, `clock.now()` (core) | audit, time |

## 7. Events / notifications / alerts emitted
| Item | When | Details |
|------|------|---------|
| alert `allergen_breach` **critical** | allergen complaint filed | entity complaint; cook id; order; dietary notes ref |
| alert `complaint_review` medium | complaint enters UNDER_REVIEW | party undetermined / not substantiated |
| alert `kitchen_fault_repeat` medium | ≥ `support.repeat_fault_threshold` kitchen faults in 7 days (SQ-6) | cook id |
| notify customer | complaint filed / compensation credited / resolved / rejected | amount, plain explanation |
| notify cook | complaint attributed to kitchen; new rating | no customer PII |
| event `rating.created` | after commit | `{ cookId }` (discovery cache invalidation) |

## 8. Validations
- `stars` integer 1–5; comment/description trimmed, no HTML (escaped on output), lengths per DDL.
- `type` enum; evidence ≤ 5 per complaint, `photo_ref` must be an object key from the upload service pattern `^uploads/[a-z0-9/-]+\.(jpg|png|webp)$`.
- Override `party` enum; `reason` ≥ 10 chars.
- Timeline timestamps compared as `timestamptz`; missing values handled per algorithm, never coerced to now.

## 9. Error handling
| Code | HTTP | Meaning |
|------|------|---------|
| VALIDATION_ERROR | 400 | |
| FORBIDDEN / NOT_FOUND | 403 / 404 | non-owner gets 404 |
| ORDER_NOT_DELIVERED | 409 | rating on non-DELIVERED order |
| ALREADY_RATED | 409 | |
| RATING_WINDOW_CLOSED / COMPLAINT_WINDOW_CLOSED | 422 | |
| COMPLAINT_NOT_ALLOWED | 422 | order status not allowed for type |
| DUPLICATE_COMPLAINT | 409 | same (order, type) open/resolved |
| COMPLAINT_CLOSED / INVALID_TRANSITION | 409 | |
| COMPENSATION_CONSUMED | 409 | reversal would overdraw credit |
| COMPENSATION_POSTED | 409 | reject after compensation posted (must override to customer first) |
| TIMELINE_UNAVAILABLE | 503 | delivery service failure; complaint saved OPEN, attribution retried by job |

## 10. Permissions
| Endpoint | Rule |
|----------|------|
| rate | customer; `order.seatUserId = req.user.id` |
| file complaint / view / add evidence | customer; `seatUserId` or `payerCustomerId` = user |
| `/cook/*` | cook; `complaint.cook_id = req.user.cookId`; response = type, order date, status, party, explanation; omits customer name, phone, address and free-text description (SQ-5) |
| `/admin/complaints*` | admin scope `ops` (finance read-only GET allowed); mutations audited |
| rider | no access to complaints in MVP |

## 11. Edge cases
- Order reallocated: kitchen fault charged to replacement cook (`order.cookId` at delivery), not original.
- Two complaints on one order (late + missing) → BR-10 cap; compensation never exceeds max applicable pct of price.
- Concurrent filing of same (order,type) → unique index; loser `DUPLICATE_COMPLAINT`. Concurrent overrides → serialized by `SELECT … FOR UPDATE` on complaint; versions unique.
- Retry after crash between ledger post and compensation row: ledger key `comp:{id}` returns existing txn; row inserted with that txnId.
- Rider offline: `pickedAt`/`deliveredAt` arrive late via sync; attribution uses `occurred_at` (device time) supplied by delivery; re-run allowed by ops override only.
- Policy changes after delivery → policy read at `order.serviceDate`; snapshot stored.
- Customer with zero-price trial order → compensation 0 (pct of 0); no ledger txn.
- Rating after complaint allowed; complaint does not alter rating.

## 12. Acceptance criteria
- SUP-AC-1 Given a DELIVERED order, When seat user rates 4, Then stored; second rating → ALREADY_RATED; non-seat user → 404.
- SUP-AC-2 Given cook with ratings [5,5,3], C=4, m=10, Then bayesian = (40+13)/13 = 4.0769.
- SUP-AC-3 Given late complaint, readyAt on time, pickedAt 25 min after slot end, delivered 40 min after window, Then party = rider, compensation 25% to payer credit, cost `platform:rider_fault_expense`.
- SUP-AC-4 Given readyAt 20 min after slot end, rider picked within grace of ready, Then party = kitchen; `cook:{id}:payable` debited.
- SUP-AC-5 Given delivered within window + L, Then not substantiated, no ledger txn, status UNDER_REVIEW.
- SUP-AC-6 Given an allergen_breach complaint, Then critical alert raised, 100% credit posted to compensation_expense, complaint UNDER_REVIEW.
- SUP-AC-7 Given compensation posted (undetermined → platform), When ops overrides to kitchen with reason, Then `moveCost` platform → cook, audit row, attribution v2; customer credit unchanged.
- SUP-AC-8 Given filing retried / processed twice, Then exactly one compensation row and one ledger txn.

## New open questions (proposed, not yet in open-questions.md)
| ID | Question | Placeholder |
|----|----------|-------------|
| SQ-1 | Rating window after delivery? Editable? | `rating.window_days = 7`, immutable |
| SQ-2 | Complaint window; attribution grace; what counts as "short-notice" reallocation? | `complaint.window_hours = 24`, `attribution.grace_minutes = 10`, short notice = 2 h before pickup slot start |
| SQ-3 | Compensation for "missing" when order was never charged (DELIVERY_FAILED/UNFULFILLED)? | 0 (customer not charged anyway) |
| SQ-4 | Compensation for `quality` / `other`? | `compensation.quality_pct = 0`, `compensation.other_pct = 0` |
| SQ-5 | Can ops change compensation amount (goodwill)? Can cook see complaint text / dispute? | no amount override; cook read-only |
| SQ-6 | Stacking cap across complaint types per order; repeat-fault threshold | cap at highest pct; `support.repeat_fault_threshold = 3` |
