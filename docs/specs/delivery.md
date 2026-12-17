# Delivery — Specification
Requirements covered: RID-01, RID-02, RID-03, RID-04, RID-05, RID-06, RID-07 (recording side), ADM-04, FIN-06 (evidence), NFR-03, NFR-04, NFR-09
Open questions touched: Q8, Q9, Q12, Q14, Q19, Q21 (+ new NQ-D1..D7, see §11)

## 1. Purpose
Riders, per-date routes (pickup stops grouped by kitchen, drop stops per order), pickup/delivery/failure recording with proof, and the offline action-sync protocol (ADR-08). Delivery is the source of truth for `picked_at` / `delivered_at` and the evidence timeline used by support for attribution (Q9). Delivery never moves money; it drives `orders.transition()` and records container movements via `containers.recordMovement()`.

## 2. Functional requirements
| ID | Requirement | Req |
|----|-------------|-----|
| DEL-FR-1 | Rider self-registers (after OTP login, role `rider`) → status `pending`; ops activates/suspends/rejects. | RID-01, ADM-04 |
| DEL-FR-2 | Rider declares availability per date; ops lists available riders per date. | RID-01 |
| DEL-FR-3 | Ops creates one route per (rider, date), assigns/unassigns/moves orders, reorders stops. | RID-02, ADM-04 |
| DEL-FR-4 | Route snapshot: pickup stops grouped by kitchen (with orders), drop stops (address, instructions, proof type, promised window); `version` + ETag for caching. | RID-02, RID-04, RID-06 |
| DEL-FR-5 | Confirm pickup per order (+ containers dispatched); report package issue (`missing`/`incorrect`/`damaged`). | RID-03, RID-07 |
| DEL-FR-6 | Per-address delivery profile: instructions, `reception_only`, required proof type (Q19). | RID-04 |
| DEL-FR-7 | Confirm delivery with proof (`customer_otp` or `reception_handover` = recipient name + photo ref) + containers delivered/collected. | RID-05, RID-07 |
| DEL-FR-8 | Record failed delivery with reason code. | RID-05 |
| DEL-FR-9 | Offline batch sync `POST /rider/sync`: dedupe by `action_id`, per-action result `applied|duplicate|conflict|rejected`, device `occurred_at` stored separately from `received_at`, clock-skew correction. | RID-06, NFR-04 |
| DEL-FR-10 | Timeline per order: `ready_at`, pickup window, `picked_at`, `delivered_at`, promised window, flags. | FIN-06, Q9 |
| DEL-FR-11 | Delay detection (`findDelayed`) and progress aggregates for ops monitors/dashboard. | ADM-01, ADM-06 |

## 3. Business rules
| ID | Rule |
|----|------|
| DEL-BR-1 | A rider sees drop addresses **only** for orders actively assigned to them, **only** when `date = today(Asia/Kolkata)`. Snapshot carries `expiresAt` = end of route date IST; client must purge cache after. Preview of other dates: none (NQ-D6). |
| DEL-BR-2 | Snapshot exposes recipient first name, drop address, instructions, proof type, promised window. Never customer phone, surname, allergies text, payment data (NFR-03; contact channel NQ-D7). |
| DEL-BR-3 | An order has at most one active assignment (`status <> 'removed'`), enforced by partial unique index. Assignable iff order date = route date and order status ∈ {CONFIRMED, PREPARING, READY}; rider `active` and `rider_availability.available = true` for that date. |
| DEL-BR-4 | Pickup window = policy `window.pickup` (Q12); promised delivery window = order's slot from `orders.getDeliveryDetails` (Q12 `window.delivery`). Both snapshotted onto the assignment at assign time. |
| DEL-BR-5 | Required proof type = address profile `proof_type`, else policy `delivery.default_proof_type` (Q19, default `customer_otp`). `reception_only = true` ⇒ `reception_handover`. Different proof type submitted ⇒ rejected unless policy `delivery.allow_proof_fallback` (NQ-D2, default false). |
| DEL-BR-6 | Delivery OTP: 4 digits, generated per order at first assignment (kept on reassignment), stored as `sha256(order_id‖otp)`; shown to the owning customer. Verified **server-side at sync** (device never holds OTP/hash). Wrong OTP ⇒ `rejected OTP_INVALID`, order stays PICKED_UP, alert `delivery_exception` (NQ-D1). |
| DEL-BR-7 | Pickup requires order READY. If order is CONFIRMED/PREPARING and policy `delivery.pickup_infers_ready` (NQ-D3, default true) ⇒ `orders.transition(→READY, meta {inferred:true})` then PICKED_UP, timeline flag `ready_inferred` (attribution treats kitchen time as unknown, Q9). Else `conflict ORDER_NOT_READY`. |
| DEL-BR-8 | Assignment transitions: `assigned→picked_up→delivered`, `picked_up→failed`, any non-terminal `→removed`. Order transitions mirror via `orders.transition` (PICKED_UP, DELIVERED, DELIVERY_FAILED) in the same tx. Charging on DELIVERED is owned by orders/ledger (ADR-05); failure charging rules are not decided (architecture "Q", NQ-D5). |
| DEL-BR-9 | Fail reasons: `customer_unreachable`, `address_not_found`, `reception_refused`, `office_closed`, `customer_refused`, `package_damaged`, `rider_issue`, `other` (note required). No automatic re-attempt (NQ-D5). |
| DEL-BR-10 | Sync dedupe: `action_id` is globally unique. Replay with same rider + same payload hash ⇒ `duplicate` + stored original result. Same id with different rider or payload ⇒ `rejected ACTION_ID_REUSED`. A *new* action whose target state is already reached by the same rider ⇒ `duplicate ALREADY_APPLIED`. |
| DEL-BR-11 | Conflict (legit action, world changed): assignment removed/moved to another rider (`ORDER_REASSIGNED`), order CANCELLED/SKIPPED/UNFULFILLED/REALLOCATING (`ORDER_CANCELLED`), state no longer allows it (`ORDER_STATE_CHANGED`, e.g. failed by other device first), `ORDER_NOT_READY`. `base_version` < current version alone is **not** a conflict: guards are re-evaluated against current state. Conflicts after food handover raise alert `sync_conflict` (critical). |
| DEL-BR-12 | Clock skew: `skew_ms = received_at − deviceNow` per batch. If `|skew_ms| > sync.clock_skew_tolerance_seconds·1000` (technical, default 120) ⇒ `effective_at = occurred_at + skew_ms`, flag `skew_corrected`; else `effective_at = occurred_at`. Clamp to `≤ received_at` (`clamped_future`) and `≥ max(assignment.created_at, previous step effective time)` (`clamped_past`). `picked_at/delivered_at/failed_at` = `effective_at`; raw `occurred_at` and `received_at` stored alongside. |
| DEL-BR-13 | Delayed pickup: assignment `assigned` and `now > pickup_window_end + sla.pickup_late_minutes` (NQ-D4, default 30). Delayed delivery: status ∈ {assigned, picked_up} and `now > promised_end + sla.late_minutes` (Q8). Late sync may later show the event happened in time; monitors resolve alerts on apply. |
| DEL-BR-14 | Containers per meal default: policy `container.per_meal_default` (NQ-C1, default 1) pre-filled in snapshot; rider-entered count wins. |

## 4. Data model
```sql
CREATE TABLE riders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES users(id),
  full_name text NOT NULL CHECK (char_length(full_name) BETWEEN 2 AND 100),
  vehicle_type text NOT NULL CHECK (vehicle_type IN ('bicycle','two_wheeler','other')),
  vehicle_reg text CHECK (vehicle_reg IS NULL OR char_length(vehicle_reg) <= 20),
  city text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','suspended','rejected')),
  status_reason text,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());

CREATE TABLE rider_availability (
  rider_id uuid NOT NULL REFERENCES riders(id), date date NOT NULL,
  available boolean NOT NULL, note text CHECK (char_length(note) <= 200),
  updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (rider_id, date));

CREATE TABLE routes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rider_id uuid NOT NULL REFERENCES riders(id), date date NOT NULL,
  status text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','in_progress','completed','cancelled')),
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_by uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (rider_id, date));
CREATE INDEX ix_routes_date ON routes(date, status);

CREATE TABLE delivery_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  route_id uuid NOT NULL REFERENCES routes(id), rider_id uuid NOT NULL REFERENCES riders(id),
  order_id uuid NOT NULL REFERENCES meal_orders(id), cook_id uuid NOT NULL, customer_id uuid NOT NULL,
  drop_address_id uuid NOT NULL, date date NOT NULL,
  pickup_seq integer NOT NULL CHECK (pickup_seq >= 1), drop_seq integer NOT NULL CHECK (drop_seq >= 1),
  status text NOT NULL DEFAULT 'assigned' CHECK (status IN ('assigned','picked_up','delivered','failed','removed')),
  version integer NOT NULL DEFAULT 1,
  pickup_window_start timestamptz NOT NULL, pickup_window_end timestamptz NOT NULL,
  promised_start timestamptz NOT NULL, promised_end timestamptz NOT NULL,
  picked_at timestamptz, picked_occurred_at timestamptz, picked_received_at timestamptz,
  delivered_at timestamptz, delivered_occurred_at timestamptz, delivered_received_at timestamptz,
  failed_at timestamptz, failed_occurred_at timestamptz, failed_received_at timestamptz,
  fail_reason text CHECK (fail_reason IN ('customer_unreachable','address_not_found','reception_refused',
    'office_closed','customer_refused','package_damaged','rider_issue','other')),
  fail_note text CHECK (char_length(fail_note) <= 500),
  flags text[] NOT NULL DEFAULT '{}',
  removed_reason text CHECK (removed_reason IN ('reassigned','unassigned','order_cancelled')),
  removed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (pickup_window_start < pickup_window_end AND promised_start < promised_end),
  CHECK ((status = 'failed') = (fail_reason IS NOT NULL)));
CREATE UNIQUE INDEX ux_assign_active_order ON delivery_assignments(order_id) WHERE status <> 'removed';
CREATE INDEX ix_assign_route ON delivery_assignments(route_id, status);
CREATE INDEX ix_assign_date_status ON delivery_assignments(date, status);

CREATE TABLE delivery_otps (order_id uuid PRIMARY KEY REFERENCES meal_orders(id), otp_hash text NOT NULL,
  failed_attempts integer NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now());

CREATE TABLE delivery_proofs (
  assignment_id uuid PRIMARY KEY REFERENCES delivery_assignments(id),
  proof_type text NOT NULL CHECK (proof_type IN ('customer_otp','reception_handover')),
  otp_verified boolean NOT NULL DEFAULT false,
  recipient_name text CHECK (char_length(recipient_name) BETWEEN 2 AND 80),
  photo_ref uuid, photo_uploaded_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (proof_type <> 'reception_handover' OR (recipient_name IS NOT NULL AND photo_ref IS NOT NULL)));

CREATE TABLE package_issues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL REFERENCES delivery_assignments(id), order_id uuid NOT NULL, rider_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('missing','incorrect','damaged')),
  note text CHECK (char_length(note) <= 500), picked boolean NOT NULL,
  occurred_at timestamptz NOT NULL, received_at timestamptz NOT NULL,
  action_id uuid UNIQUE, created_at timestamptz NOT NULL DEFAULT now());

CREATE TABLE address_delivery_profiles (
  address_id uuid PRIMARY KEY REFERENCES addresses(id),
  reception_only boolean NOT NULL DEFAULT false,
  proof_type text NOT NULL CHECK (proof_type IN ('customer_otp','reception_handover')),
  instructions text CHECK (char_length(instructions) <= 500),
  updated_by uuid NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (NOT reception_only OR proof_type = 'reception_handover'));

CREATE TABLE rider_sync_actions (
  action_id uuid PRIMARY KEY, rider_id uuid NOT NULL REFERENCES riders(id), device_id text NOT NULL,
  type text NOT NULL CHECK (type IN ('pickup_confirmed','package_issue','delivered','delivery_failed','containers_returned_to_kitchen')),
  order_id uuid, payload jsonb NOT NULL, payload_hash text NOT NULL, base_version integer NOT NULL,
  occurred_at timestamptz NOT NULL, effective_at timestamptz, received_at timestamptz NOT NULL,
  skew_ms integer NOT NULL, flags text[] NOT NULL DEFAULT '{}',
  result_status text NOT NULL CHECK (result_status IN ('applied','conflict','rejected')),
  result_code text, result jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ix_sync_rider_received ON rider_sync_actions(rider_id, received_at DESC);
CREATE INDEX ix_sync_conflicts ON rider_sync_actions(received_at) WHERE result_status <> 'applied';
```
`duplicate` is a response status only (never stored). Every assignment change bumps `delivery_assignments.version` and `routes.version` in the same tx.

## 5. API
| Method & path | Role | Request | Response | Errors |
|---|---|---|---|---|
| POST /rider/profile | rider (any status) | `{fullName, vehicleType, vehicleReg?, city}` | 201 Rider | RIDER_EXISTS |
| GET / PATCH /rider/profile | rider | patch: `{fullName?, vehicleType?, vehicleReg?}` | Rider | — |
| PUT /rider/availability/:date | rider active | `{available: boolean, note?}` | Availability | DATE_IN_PAST, ROUTE_IN_PROGRESS |
| GET /rider/availability?from&to | rider | range ≤ 31 d | Availability[] | — |
| GET /rider/routes/:date | rider active | `If-None-Match: "v{n}"` | 200 RouteSnapshot + `ETag` / 304 | ROUTE_DATE_NOT_ACTIVE, ROUTE_NOT_FOUND |
| POST /rider/sync | rider active | SyncRequest | 200 SyncResponse | VALIDATION_FAILED (envelope), BATCH_TOO_LARGE |
| PUT /rider/proof-photos/:photoRef | rider active | `image/jpeg` ≤ 2 MB | 204 (idempotent) | PHOTO_NOT_REFERENCED, PAYLOAD_TOO_LARGE |
| GET /customer/orders/:orderId/delivery-otp | customer (owner) | — | `{otp, validForDate}` | ORDER_NOT_FOUND, OTP_NOT_ISSUED |
| PUT /customer/addresses/:addressId/delivery-profile | customer (owner) | `{receptionOnly, instructions?}` | Profile | ADDRESS_NOT_FOUND |
| GET /admin/riders?status&date | admin ops | — | Rider[] (+availability) | — |
| POST /admin/riders/:id/status | admin ops | `{status:'active'\|'suspended'\|'rejected', reason}` | Rider | INVALID_STATUS_CHANGE, ROUTE_IN_PROGRESS |
| POST /admin/routes | admin ops | `{riderId, date}` | 201 Route | ROUTE_EXISTS, RIDER_NOT_ACTIVE, RIDER_UNAVAILABLE |
| GET /admin/routes?date / GET /admin/routes/:id | admin ops | — | Route[] w/ progress / RouteDetail | ROUTE_NOT_FOUND |
| POST /admin/routes/:id/assignments | admin ops | `{orderIds: uuid[1..100]}` | `{assigned: id[], failed: [{orderId, code}]}` | ROUTE_CLOSED |
| PUT /admin/routes/:id/sequence | admin ops | `{pickupCookIds: uuid[], dropOrderIds: uuid[]}` (full permutation) | RouteDetail | SEQUENCE_MISMATCH |
| POST /admin/assignments/:orderId/move | admin ops | `{toRouteId, reason}` | Assignment | ALREADY_PICKED_UP, ROUTE_DATE_MISMATCH |
| DELETE /admin/assignments/:orderId | admin ops | `{reason}` | 204 | ALREADY_PICKED_UP |
| GET /admin/orders/unassigned?date | admin ops | — | OrderSummary[] | — |
| GET /admin/orders/:id/delivery-timeline | admin ops/finance | — | DeliveryTimeline | ORDER_NOT_FOUND |
| PUT /admin/addresses/:addressId/delivery-profile | admin ops | `{receptionOnly, proofType, instructions?}` | Profile | — |
| GET /admin/sync-actions?riderId&date&status | admin ops | cursor paging | SyncAction[] | — |

**SyncRequest** `{ deviceId: string(1..64), deviceNow: ISO datetime, actions: Action[1..100] }`; `Action = { actionId: uuid, type, orderId: uuid|null, occurredAt: ISO, baseVersion: int≥0, payload }`:
| type | orderId | payload |
|---|---|---|
| pickup_confirmed | required | `{containersCount: int 0..10}` |
| package_issue | required | `{kind:'missing'\|'incorrect'\|'damaged', note?: ≤500, picked: boolean}` (picked=true ⇒ also performs pickup) |
| delivered | required | `{proof: {type:'customer_otp', otp: /^\d{4}$/} \| {type:'reception_handover', recipientName: 2..80, photoRef: uuid}, containersDelivered: int 0..10, containersCollected: int 0..20}` |
| delivery_failed | required | `{reason: FailReason, note?: ≤500 (required if 'other'), containersCollected: int 0..20}` |
| containers_returned_to_kitchen | null | `{cookId: uuid, count: int 1..50}` (cook must be on rider's route today) |

**SyncResponse** `{ serverTime, routeVersion, results: [{ actionId, status:'applied'|'duplicate'|'conflict'|'rejected', code?, message?, orderId, assignmentVersion?, effectiveAt?, original?: Result }] }` — same order as request. Actions processed **in array order** (client sends outbox FIFO), each in its own savepoint; one failure never rolls back others.

**RouteSnapshot** `{ routeId, date, version, status, generatedAt, expiresAt, pickups: [{ seq, cookId, kitchenName, address, lat, lng, windowStart, windowEnd, orders: [{ orderId, assignmentVersion, status, mealLabel, containersExpected }] }], drops: [{ seq, orderId, assignmentVersion, status, recipientFirstName, address: {line1, line2, landmark, pincode, lat, lng}, instructions, receptionOnly, proofType, promisedStart, promisedEnd }] }`.

## 6. Service interface
```ts
// Actor = core Actor { id: string|null; role: Role|'system'; scopes: Scope[] } (docs/contracts.md)
export function registerRider(userId: string, input: RegisterRiderInput): Promise<Rider>;
export function setRiderStatus(riderId: string, status: 'active'|'suspended'|'rejected', reason: string, actor: Actor): Promise<Rider>;
export function setAvailability(riderId: string, date: string, available: boolean, note?: string): Promise<RiderAvailability>;
export function listAvailableRiders(date: string): Promise<Rider[]>;
export function createRoute(riderId: string, date: string, actor: Actor): Promise<Route>;
export function assignOrders(routeId: string, orderIds: string[], actor: Actor): Promise<{ assigned: string[]; failed: { orderId: string; code: string }[] }>;
export function moveAssignment(orderId: string, toRouteId: string, reason: string, actor: Actor): Promise<Assignment>;
export function unassignOrder(orderId: string, reason: string, actor: Actor): Promise<void>;
/** in_tx handler of orders `order.status_changed` (was onOrderChanged called directly by orders/fulfilment; cycle break). */
export function onOrderStatusChanged(e: { orderId: string; from: OrderStatus|null; to: OrderStatus; cookId: string;
  previousCookId?: string; deliveryDate: string; version: number }, tx: Tx): Promise<void>;
export function getRouteSnapshot(riderUserId: string, date: string): Promise<RouteSnapshot>;
export function sync(riderUserId: string, req: SyncRequest, receivedAt: Date): Promise<SyncResponse>;
export function getTimeline(orderId: string): Promise<DeliveryTimeline | null>;
export function findDelayed(date: string, now: Date): Promise<{ pickups: DelayItem[]; deliveries: DelayItem[] }>;
export function listUnassignedOrders(date: string): Promise<OrderSummary[]>;
export function progress(date: string): Promise<{ assigned: number; pickedUp: number; delivered: number; failed: number; unassigned: number; ridersActive: number }>;
export function listRiders(f: { status?: RiderStatus[]; date: string }): Promise<Array<{ rider: Rider; available: boolean; route: Route|null; lastSyncAt: string|null; pendingStops: number }>>; // ops
export function riderIsAssignedToOrder(riderUserId: string, orderId: string, date: string): Promise<boolean>;
// DeliveryTimeline = { orderId, riderId, readyAt, readyInferred, pickupWindowStart, pickupWindowEnd, pickedAt, pickedReceivedAt,
//   deliveredAt, deliveredReceivedAt, promisedStart, promisedEnd, failedAt, failReason, flags: string[], packageIssues: PackageIssue[] }
```
### Dependencies
| Function | Used for |
|---|---|
| `orders.getDeliveryDetails(orderIds: string[], tx?)` → `{orderId, date, status, cookId, customerId, addressId, address, recipientFirstName, mealLabel, slot:{start,end}, readyAt}[]` | assign, snapshot, timeline |
| `orders.transition(orderId, to, actor, {expectedVersion?, reason?, at?, data?: {inferred?, failReason?}}, tx)` | READY(inferred)/PICKED_UP/DELIVERED/DELIVERY_FAILED |
| `orders.listForDate(date, {statuses?, cursor?})` | unassigned list |
| `orders.getOrder(orderId)` → check `payerUserId`/`memberUserId` (was `assertCustomerOwns`) | OTP endpoint |
| `cooks.getKitchenPickupInfo(cookIds: string[])` → `{cookId, kitchenName, line1, locality, pincode, lat, lng}[]` | pickup stops |
| `identity.assertAddressUsable(addressId, userId)` (was `assertAddressOwner`); effective proof = `address_delivery_profiles.proof_type ?? Address.proofType` | profile endpoint |
| `containers.recordMovement(input, tx)` | box movements |
| `notifications.raiseAlert({type, severity, entityType, entityId, message, details?, dedupeKey?}, tx?)` (type/severity per notifications.md §3 mapping, original name in `details.subtype`), `notifications.resolveByDedupeKey(dedupeKey, actorId|null, note?, tx?)`, `notifications.notify(userId, {type, title, body, entityType?, entityId?}, tx?)` | alerts, OTP to customer |
| event `order.status_changed` (in_tx) → `onOrderStatusChanged` | reassignment/cancel handling |
| `policy.get(key, at?)`, `audit.write(entry, tx)`, `clock.now()`, `storage.putObject(key, bytes)` | core |

## 7. Events / notifications / alerts emitted
| Trigger | Output |
|---|---|
| First assignment of order | `notifications.notify(customer, 'delivery_otp', {orderId, otp})` |
| Delivered / failed | notify customer (`order_delivered` / `delivery_failed` with reason) |
| package_issue | alert `delivery_exception` (warning; `missing` ⇒ critical), dedupe `pkg:{orderId}` |
| delivery_failed | alert `failed_delivery` (critical), dedupe `fail:{orderId}` |
| OTP_INVALID, proof mismatch | alert `delivery_exception` (critical), dedupe `proof:{orderId}` |
| Conflict after pickup/deliver | alert `sync_conflict` (critical), dedupe `sync:{orderId}` |
| Order cancelled while `picked_up` | alert `delivery_exception`, assignment kept |
| Rider sets unavailable with planned route | rejected if `in_progress`; else alert `rider_unavailable`, dedupe `rider:{riderId}:{date}` |
| Delivered/picked applied | `resolveAlert('delay_pickup:{orderId}' / 'delay_delivery:{orderId}')` |

## 8. Validations
zod per §5; dates `YYYY-MM-DD`; `occurredAt` must parse and be within `[routeDate−1d, received_at+1d]` else `rejected OCCURRED_AT_INVALID`; `deviceNow` required; sequence body must be an exact permutation of current pickups/drops; photo upload accepted only if `photoRef` appears in an applied proof of this rider.

## 9. Error handling
| Code | HTTP | | Code | HTTP |
|---|---|---|---|---|
| VALIDATION_FAILED | 400 | | ROUTE_DATE_NOT_ACTIVE | 403 |
| BATCH_TOO_LARGE | 413 | | RIDER_NOT_ACTIVE | 403 |
| PAYLOAD_TOO_LARGE | 413 | | ROUTE_NOT_FOUND / ORDER_NOT_FOUND / ADDRESS_NOT_FOUND | 404 |
| RIDER_EXISTS, ROUTE_EXISTS | 409 | | ROUTE_CLOSED, ROUTE_IN_PROGRESS, ALREADY_PICKED_UP | 409 |
| RIDER_UNAVAILABLE, ORDER_ALREADY_ASSIGNED, ORDER_NOT_ASSIGNABLE | 409 | | SEQUENCE_MISMATCH, ROUTE_DATE_MISMATCH, DATE_IN_PAST | 422 |
| OTP_NOT_ISSUED | 404 | | INVALID_STATUS_CHANGE | 409 |

Per-action codes (in 200 body): applied — none; duplicate — `REPLAY`, `ALREADY_APPLIED`; conflict — `ORDER_REASSIGNED`, `ORDER_CANCELLED`, `ORDER_STATE_CHANGED`, `ORDER_NOT_READY`; rejected — `VALIDATION_FAILED`, `NOT_ASSIGNED_TO_RIDER`, `OTP_INVALID`, `PROOF_TYPE_MISMATCH`, `ACTION_ID_REUSED`, `OCCURRED_AT_INVALID`, `INVALID_TRANSITION`.

## 10. Permissions
| Endpoint group | Rule |
|---|---|
| /rider/* | role `rider`; rider resolved from `req.user.id`; status `active` except profile/register. Route only own `(rider, date)` with date = today IST; sync actions on orders not on rider's routes (ever) ⇒ `rejected NOT_ASSIGNED_TO_RIDER` (no existence leak: same code for non-existent order). |
| /customer/* | role `customer`; ownership via `orders.assertCustomerOwns` / `identity.assertAddressOwner`; failure ⇒ 404. |
| /admin/* | role `admin` + scope `ops`; timeline also scope `finance`. Mutations write `audit_log` in same tx. |

## 11. Edge cases
- Double tap offline (same `action_id` twice in one batch) ⇒ 2nd `duplicate REPLAY`.
- Two devices, same rider, same action concurrently ⇒ PK insert race; loser returns `duplicate`.
- Two devices, different actions (deliver vs fail) ⇒ first committed wins (`SELECT … FOR UPDATE` on assignment); second `conflict ORDER_STATE_CHANGED`.
- Ops cancels/reassigns while rider offline, rider delivers ⇒ `conflict`, alert `sync_conflict`, nothing overwritten.
- Replacement cook confirmed (`order.status_changed` with new cookId → `onOrderStatusChanged`) before pickup ⇒ assignment `cook_id` updated, pickup stop moves, versions bumped.
- Device clock 3 h behind ⇒ skew correction; device time in future ⇒ clamp.
- Sync arrives next day ⇒ still applied (route date check is on snapshot read, not on sync).
- Reception-only flag set after snapshot cached ⇒ version bump; old OTP proof still accepted only if policy fallback (NQ-D2).
- New open questions: **NQ-D1** wrong OTP discovered at sync after handover; **NQ-D2** proof fallback; **NQ-D3** pickup before READY; **NQ-D4** `sla.pickup_late_minutes`; **NQ-D5** failed-delivery re-attempt and customer-fault charging; **NQ-D6** route preview before date; **NQ-D7** rider ↔ customer contact channel (masked call?); **NQ-D8** rider verification checklist.

## 12. Acceptance criteria
| ID | Given / When / Then |
|---|---|
| DEL-AC-1 | Given order READY assigned to rider R, when R syncs `pickup_confirmed`, then result `applied`, order PICKED_UP, `picked_at` set, `dispatched_from_kitchen` movement recorded. |
| DEL-AC-2 | Given an applied action, when same `action_id`+payload is resent, then `duplicate` with original result and no new side effects. |
| DEL-AC-3 | Given order moved to rider S while R offline, when R syncs `delivered`, then `conflict ORDER_REASSIGNED` and order unchanged. |
| DEL-AC-4 | Given order CANCELLED, when R syncs pickup, then `conflict ORDER_CANCELLED`. |
| DEL-AC-5 | Given deviceNow 3 h behind server, when actions sync, then `effective_at` corrected by skew, raw `occurred_at` stored, flag `skew_corrected`. |
| DEL-AC-6 | Given rider R, when R requests route of another date or sees an unassigned order, then 403 / order absent. |
| DEL-AC-7 | Given `reception_only` address, when `delivered` with recipient name + photoRef, then applied with proof stored; with OTP proof ⇒ `rejected PROOF_TYPE_MISMATCH`. |
| DEL-AC-8 | Given wrong OTP, then `rejected OTP_INVALID`, order stays PICKED_UP, critical alert raised. |
| DEL-AC-9 | Given `delivery_failed` with reason `other` and no note, then `rejected VALIDATION_FAILED`; with valid reason ⇒ DELIVERY_FAILED, alert `failed_delivery`. |
| DEL-AC-10 | Given cached snapshot version v, when nothing changed, then GET with `If-None-Match: "v"` ⇒ 304; after assign ⇒ 200 with v+1. |
| DEL-AC-11 | Given an order already actively assigned, when assigned to a second route, then `ORDER_ALREADY_ASSIGNED`. |
| DEL-AC-12 | Given timeline request, then response contains readyAt, pickup window, pickedAt, deliveredAt, promised window and flags. |
