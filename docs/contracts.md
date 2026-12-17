# Dabba — Canonical Module Contracts

If this file and a spec's §6 or Dependencies section disagree, **this file wins**. Specs were patched to match it on 2026-12-16.
Scope: backend modules in `apps/api/src/modules/*`, plus notifications (`notifications.md`) and ops (`ops.md`).

## 1. Core (`apps/api/src/core`): types and services

```ts
// ids & scalars
export type Uuid = string;                 // all ids are uuid v4 strings (UserId, CookId, OrderId … are aliases of Uuid)
export type Paise = number;                // integer paise; must pass Number.isSafeInteger; DB = bigint
export type BizDate = string;              // 'YYYY-MM-DD', Asia/Kolkata business date
export type Iso = string;                  // ISO-8601 timestamptz in API/service views
export type Role = 'customer'|'cook'|'rider'|'admin';
export type Scope = 'ops'|'finance';       // admin only
export interface Actor { id: Uuid|null; role: Role|'system'; scopes: Scope[] }   // id null only for 'system'
export type DietaryTag = 'veg'|'non_veg'|'egg'|'jain'|'no_onion_garlic';           // shared enum, packages/shared
export type Allergen = 'peanut'|'tree_nut'|'dairy'|'gluten'|'soy'|'sesame'|'egg'|'fish'|'shellfish'|'mustard';
export interface GeoPoint { lat: number; lng: number; pincode: string }

// errors
export class AppError extends Error {
  constructor(public code: string, public status: number, message?: string, public details?: Record<string, unknown>);
}
// Shared codes: VALIDATION_ERROR 400 · UNAUTHENTICATED 401 · FORBIDDEN 403 · NOT_FOUND 404 · VERSION_CONFLICT 409
// INVALID_TRANSITION 409 · IDEMPOTENCY_CONFLICT 409 · INTERNAL 500. Module codes live in each spec §9 (UPPER_SNAKE).

// db: ADR-02
export interface Tx {
  query<T = any>(sql: string, params?: unknown[]): Promise<{ rows: T[]; rowCount: number }>;
  savepoint<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;   // ROLLBACK TO SAVEPOINT on throw, then rethrow
}
export const db: { query: Tx['query']; tx<T>(fn: (tx: Tx) => Promise<T>): Promise<T> };  // READ COMMITTED

// audit: ADR-11. tx is REQUIRED (same-tx rule)
export const audit: { write(e: { actor: Actor; action: string; entityType: string; entityId: string;
  before?: unknown; after?: unknown; reason?: string }, tx: Tx): Promise<void> };

// policy: ADR-06
export const policy: {
  get<T>(key: string, at?: Date|BizDate, tx?: Tx): Promise<T>;                              // throws POLICY_MISSING 500
  getVersioned<T>(key: string, at?: Date|BizDate, tx?: Tx): Promise<{ value: T; version: number }>;
};

// policy admin (used by ops only; createVersion is audited in the same tx)
//   policy.list(): Promise<PolicySummary[]> · policy.versions(key): Promise<PolicyVersion[]>
//   policy.createVersion(key, { value, effectiveFrom?, reason, expectedVersion }, actor: Actor, tx?): Promise<PolicyVersion>   // VERSION_CONFLICT
//   policy.schemaFor(key): ZodSchema
// audit.query(f: { entityType?; entityId?; actorId?; from?; to?; cursor? }): Promise<{ items: AuditEntry[]; nextCursor: string|null }>
export const locks: { withAdvisoryLock<T>(key: string, fn: () => Promise<T>): Promise<T | 'locked'> };   // ADR-14 jobs

// clock: ADR-12 (injectable)
export const clock: { now(): Date; today(): BizDate; toBizDate(d: Date): BizDate };

// storage (opaque object refs, e.g. proof photos and documents)
export const storage: { putObject(key: string, bytes: Uint8Array, contentType: string): Promise<{ ref: string }>;
  signedUrl(ref: string, ttlSec?: number): Promise<string> };

// events: in-process bus
export const events: {
  emit<N extends EventName>(name: N, payload: EventPayload[N], tx?: Tx): Promise<void>;
  on<N extends EventName>(name: N, handler: (p: EventPayload[N], tx: Tx) => Promise<void>, mode: 'in_tx'|'after_commit'): void;
};
```
Event bus rules:
- `in_tx` handlers run inside the emitter's `tx`. If one throws, the emitter's transaction rolls back and the error propagates to the emitter's caller (this is how a lower module can be vetoed without importing a higher one).
- `after_commit` handlers run after commit, each in its own fresh `tx`. They must be idempotent, and a failure is logged and raises an alert (`event_handler_failed`).
- If `emit` is called without `tx`, both kinds run as `after_commit`.
- Handlers are registered at boot in each module's `register()`. The emitter never imports the listener.

**Conventions.**
- Every exported service function takes an optional trailing `tx?: Tx`. Event handlers take a required `tx`.
- Admin mutations take an `actor: Actor` and call `audit.write` in the same transaction.
- `notifications.notify` and `raiseAlert` take the caller's `tx` so that they commit atomically with the change that caused them.
- Cross-module foreign keys are allowed for referential integrity only. Never read another module's table.

## 2. Canonical service exports per module

Each entry lists the module's own exports (as specified in its spec §6), then the canonical changes. Where specs disagreed, the old form is given as "was …".

### notifications (owner spec: notifications.md §6)
```ts
notify(userId: Uuid, m: { type: string; title: string; body: string; entityType?: string; entityId?: string }, tx?: Tx): Promise<void>
notifyAdmins(scope: Scope, m: Parameters<typeof notify>[1], tx?: Tx): Promise<void>            // uses identity.listAdmins
raiseAlert(a: { type: AlertType; severity: 'info'|'warning'|'critical'; entityType: string; entityId: string;
  message: string; details?: Record<string, unknown>; dedupeKey?: string }, tx?: Tx): Promise<{ alertId: Uuid; created: boolean }>
resolveByDedupeKey(dedupeKey: string, actorId: Uuid|null, note?: string, tx?: Tx): Promise<{ resolved: boolean }>  // auto-resolve
ackAlert(alertId, actorId, note?) · resolveAlert(alertId, actorId, note?) · assignAlert(alertId, assigneeId, actorId): Promise<Alert>
listAlerts(f: AlertFilter): Promise<{ items: Alert[]; nextCursor: string|null }> · countOpenAlerts(scopes: Scope[]): Promise<Record<Severity, number>>
```
- `AlertType` is a closed set (NTF-BR-1): `cook_unavailable`, `capacity_shortage`, `unassigned_orders`, `replacement_failed`, `delayed_pickup`, `delayed_delivery`, `failed_delivery`, `missing_containers`, `complaint`, `allergen_breach`, `financial_discrepancy`.
- **Adopted: the mapping in notifications.md §3.** A non-canonical alert name in another spec maps to its canonical type, and the original name goes in `details.subtype` (for example `REALLOCATION_ESCALATED` becomes `replacement_failed` with `subtype` `REALLOCATION_ESCALATED`).
- Severity mapping: `low` → `info`, `medium` → `warning`, `high` → `critical`. Specs are not rewritten: implementers apply the mapping at the call site.
- `cook.pending_verification`, `cook.kitchen_changed` and OTP abuse are not alerts. They go to the admin inbox through `notifyAdmins('ops', …)`.
- Was `notify(userId, {type, entity, entityId, data})` in subscriptions.
- Was `notify(userId, {kind, title, body, data})` in ledger.
- Was `raiseAlert({entity, …})` in orders and fulfilment. The field is now `entityType`.
- Was `resolveAlert(dedupeKey, actor, note)` in delivery and containers. Now `resolveByDedupeKey`.

### identity
The functions in identity §6 are unchanged. Added:
```ts
hashPhone(phone: string): string                       // pure, HMAC(pepper); for seat invites (subscriptions)
hashDeviceFingerprint(raw: string): string             // pure, sha256; equals user_devices.fp_hash (growth)
searchUsers(f: { role?: Role; q?: string; cursor?: string; limit?: number }): Promise<{ items: User[]; nextCursor: string|null }>  // ops
listAdmins(scope: Scope, tx?): Promise<User[]>           // notifications.notifyAdmins, ops
```
- **Identity never calls notifications.** OTP abuse emits the event `identity.otp_abuse_suspected`; ops listens and calls `notifyAdmins`. This breaks the cycle notifications → identity → notifications (see §6).
- Use `getCookSafeCustomerViews(userIds)` for any first name shown to a cook, and `getUsers(userIds)` for admin views. Was `identity.getDisplayNames` in containers.
- Use `assertAddressUsable(addressId, ownerUserId)`. Was `identity.assertAddressOwner` in delivery.
- Growth gets the address hash from `getAddress(id).addressHash` and phone and device keys from `getTrialIdentityKeys(userId)`. Was `getPhoneHash` and `getAddressHash` in growth.
- Phone is always verified, because login is by OTP only. `User` has no `phoneVerified` field, and growth's `PHONE_UNVERIFIED` check is always false.

### cooks
The functions in cooks §6 are unchanged. Added:
```ts
export interface CookPublic { id: Uuid; displayName: string; bio: string|null; cuisineTags: string[]; locality: string; verifiedAt: Iso|null }
getKitchenPickupInfo(cookIds: Uuid[], tx?): Promise<Array<{ cookId: Uuid; kitchenName: string; line1: string; locality: string;
  pincode: string; lat: number; lng: number }>>             // delivery and containers only (kitchen line1 is private)
// ops admin (audited, each emits the matching cook.* event):
listCooks(f: { status?: CookStatus[]; city?: string; q?: string; cursor?: string; limit?: number }): Promise<{ items: Cook[]; nextCursor: string|null }>
countByStatus(tx?): Promise<Record<CookStatus, number>>
verify(cookId, actor: Actor, note?) · reject(cookId, actor, note) · suspend(cookId, actor, note) · reinstate(cookId, actor, note?): Promise<Cook>
getStatusHistory(cookId): Promise<Array<{ from: CookStatus|null; to: CookStatus; actorId: Uuid|null; note: string|null; at: Iso }>>
```
- Use `isAvailableOn(cookId, date)`. Was `cooks.isAvailable` in subscriptions, orders and fulfilment.
- Use `servesLocation(cookId, point)`; the caller resolves the address with `identity.getAddress`. Was `cooks.servesAddress(cookId, addressId)` in subscriptions and fulfilment.
- Use `Cook.status === 'verified'` or `assertCookActive`. Was `getCook → {status, verified}`.
- Replacement pre-filter: was `cooks.listServingCooks({addressId, date})` in fulfilment. Now use `discovery.findReplacementCandidates`.

### menus
The functions in menus §6 are unchanged. Added:
```ts
export interface Plan { id: Uuid; cookId: Uuid; name: string; dietaryTag: DietaryTag; excludesAllergens: Allergen[];
  mealSlot: 'lunch'; lengthWorkingDays: number; pricePerMealPaise: Paise; status: 'active'|'retired' }
checkMealCompatibility(cookId: Uuid, date: BizDate, person: { diet: DietaryTag; allergens: Allergen[] }, tx?)
  : Promise<{ compatible: boolean; reasons: Array<'NO_MENU'|'DIET_MISMATCH'|'ALLERGEN'> }>   // uses getMealForDate + acceptableTags
```
- Use `isPlanCompatible(plan, person)`, which is pure. Was `menus.planSupportsDiet(planId, …)` in subscriptions.
- Use `checkMealCompatibility`. Was `menus.checkCompatibility(cookId, date, …)` in orders and fulfilment.
- Use `getPlan → Plan`. Was a shape with `{dietTags[], active}`.
- Replacement price is `RankedCook.compatiblePlans[0].pricePerMealPaise`. Was `menus.getMealPrice` in fulfilment.

### capacity
The functions in capacity §6 are unchanged (`reserve`, `reserveMany`, `release`, `releaseRange`, `getReservations`, `getHeadroom`, `getUtilisation`, `verifyIntegrity`, handlers). Added:
```ts
reassign(i: { refType: CapacityRefType; refId: Uuid; date: BizDate; toCookId: Uuid }, tx: Tx): Promise<Reservation>
  // one SAVEPOINT: release the held ref (reason 'reallocated') + reserve the same ref at toCookId; on any error the old hold is intact.
  // throws the same codes as reserve; NOT_FOUND if the ref is not held.
```
**Reference rule.**
- A seat-day hold is `{refType: 'subscription_seat' | 'trial', refId: seatId, date}` with `qty = 1`.
- The hold keeps that ref for its whole life: the subscription owns it until `markOrdered`, and the order owns it after that.
- Reallocation moves the hold with `reassign`. It is never released and then re-reserved under a new ref.
- `refType: 'order'` is reserved for future use (ops ad-hoc orders).
- Was `capacity.reserve(cookId, date, n, tx) → boolean` and `release(cookId, date, n, tx)` in subscriptions, orders and fulfilment. Now ref-based; failures throw `AppError`.
- Was `capacity.getRemaining` in fulfilment. Now `getHeadroom`.

### discovery
The functions in discovery §6 are unchanged: `searchCooks`, `findReplacementCandidates`, `computeScore`, `loadRankingPolicy`.
- Was `discovery.rankCooks({cookIds, addressId, date})` in fulfilment. Now `findReplacementCandidates({date, point, people, qty, excludeCookIds})`.

### growth
The growth §6 functions stay: `checkTrialEligibility`, `claimTrial`, `attachTrialSubscription`, `voidTrial`, `getOrCreateReferralCode`, `applyReferralCode`, `listRewards`. Changed:
```ts
onOrderDelivered(e: EventPayload['order.delivered'], tx: Tx): Promise<void>        // after_commit
onSubscriptionCreated(e: EventPayload['subscription.created'], tx: Tx): Promise<void>     // in_tx → growth_customer_facts
onSubscriptionActivated(e: EventPayload['subscription.activated'], tx: Tx): Promise<void> // in_tx → growth_customer_facts
getCustomerGrowthSummary(userId: Uuid): Promise<{ trial: {id, status, createdAt}|null; referral: { code: string|null;
  asReferee: {status}|null; referredCount: number; rewardsPaise: Paise } }>                // ops customer 360
```
- Growth no longer calls subscriptions. Was `subscriptions.hasAnySubscription` and `hasPriorPaidSubscription`. These broke a cycle, see §6.
- GRO-BR-6 and GRO-BR-7 now read the growth-owned projection `growth_customer_facts(user_id PK, first_subscription_at, first_paid_subscription_at)`.
- Was `policy.version(key)`. Now `policy.getVersioned`.
- Was `ledger.reverse(txnId, {idempotencyKey, memo})`. Now `ledger.reverse(txnId, {reason, actorId}, tx)`, and the key is derived as `reversal:{txnId}`.

### subscriptions
Kept from subscriptions §6: `workingDays`, `isWorkingDay`, `getCutoffs`, `onPaymentCaptured` (after_commit handler of `payment.captured`), `expirePaymentHolds`, `listSchedulableSeatDays`, `markOrdered`, `getSeatDay`, `getCookSchedule`, `getSubscriptionSummary`. `SeatDayView.diet` is now `DietaryTag`, and `allergens` is `Allergen[]`. Changed:
```ts
listPeriodsToSettle(businessDate: BizDate, tx?): Promise<Array<{ periodId: Uuid; subscriptionId: Uuid; endDate: BizDate }>>
settlePeriod(periodId: Uuid, stats: { deliveredPaise: Paise; allTerminal: boolean }, tx: Tx): Promise<{ settled: boolean }>  // idempotent
countActive(date: BizDate, tx?): Promise<{ subscriptions: number; seats: number }>          // ops
listForUser(userId: Uuid, tx?): Promise<SubscriptionSummary[]>                             // ops (owner + member)
```
- Was `Diet = 'veg'|'jain'|'eggetarian'|'nonveg'`. Now the shared `DietaryTag`; identity and menus own that enum.
- Was `settleEndedPeriods(businessDate)`, which called `orders.sumDeliveredForPeriod` and `allTerminalForPeriod`. Now the settlement job (`jobs/`) calls `listPeriodsToSettle`, then `orders.getPeriodOrderStats`, then `settlePeriod`.
- Removed `hasPriorPaidSubscription` and `hasAnySubscription`; growth uses events instead.
- Post-generation changes: was `orders.applySeatDayChange(…)`, a direct call. Now an in_tx `seat_day.changed` event. The orders handler may throw (for example `ORDER_IN_PROGRESS`), which rolls the change back.
- Late-skip cook compensation (Q3, SUB-Q3): was `ledger.compensateLateSkip`. Now `ledger.post({kind:'compensation', idempotencyKey:'lateskip:'+orderId, entries:[{platform:compensation_expense +a},{cook:{id}:payable −a}]})`.

### orders
Kept from orders §6: `generateOrders`, `transition`, `beginReallocation`, `completeReallocation`, `listOrdersForCookDate`, `getOrder`. Changed or added:
```ts
// OrderView += seatId, periodId, seatLabel, deliveredAt: Iso|null, changedAt: Iso; diet: DietaryTag; allergens: Allergen[]
transition(orderId, to: OrderStatus, actor: Actor,
  opts?: { expectedVersion?: number; reason?: string; at?: Date; data?: Record<string, unknown> }, tx?): Promise<OrderView>
listForDate(date: BizDate, f?: { statuses?: OrderStatus[]; cursor?: string; limit?: number }, tx?): Promise<{ items: OrderView[]; nextCursor: string|null }>
countByStatus(date: BizDate, tx?): Promise<Record<OrderStatus, number>>                    // ops
getDeliveryDetails(orderIds: Uuid[], tx?): Promise<Array<{ orderId: Uuid; date: BizDate; status: OrderStatus; cookId: Uuid;
  customerId: Uuid; addressId: Uuid; address: Address; recipientFirstName: string; mealLabel: string;
  slot: { start: Iso; end: Iso }; readyAt: Iso|null }>>
getCookReliabilityStats(cookIds: Uuid[], sinceDate: BizDate, tx?): Promise<Map<Uuid, { assigned: number; fulfilled: number }>>
getPeriodOrderStats(periodIds: Uuid[], tx?): Promise<Map<Uuid, { deliveredCount: number; deliveredPaise: Paise; allTerminal: boolean }>>
listForReconciliation(from: BizDate, to: BizDate, tx?): Promise<Array<{ orderId: Uuid; status: OrderStatus; deliveryDate: BizDate }>>
onSeatDayChanged(e: EventPayload['seat_day.changed'], tx: Tx): Promise<void>          // in_tx; replaces applySeatDayChange
onMenuDayChanged(e: EventPayload['menu.day_changed'], tx: Tx): Promise<void>          // after_commit; may request reallocation
```
- Was `transition(orderId, to, actor, tx, meta?)` in delivery. Now uses the orders signature; `opts.data` carries `{inferred, failReason, …}`.
- Was `orders.get(orderId) → {serviceDate, payerCustomerId, seatUserId, customerPricePaise, reallocatedAt, …}` in ledger and support. Now `getOrder` and `OrderView`. Mapping: `serviceDate→deliveryDate`, `payerCustomerId→payerUserId`, `seatUserId→memberUserId`, `customerPricePaise→billedPricePaise`, `isReplacement/reallocatedAt→cookId !== originalCookId`, `isTrial→funding==='trial'`.
- Delivery and ops both use `listForDate`; the cursor parameter is the ops shape.
- Was `orders.assertCustomerOwns` in delivery. Now `getOrder` plus a check against `payerUserId` or `memberUserId`.
- Was `fulfilment.requestReallocation(…)`. Now orders emits `order.reallocation_requested`, after_commit.
- `sumDeliveredForPeriod` and `allTerminalForPeriod` are replaced by `getPeriodOrderStats`. `getChargeContext` is now internal.
- `completeReallocation` capacity contract:
  - `assigned`: fulfilment has already called `capacity.reassign`, and orders sets `capacity_cook_id = cookId`.
  - `unfulfilled` or `opted_out`: orders calls `capacity.release({refType, refId: seatId, date, reason})` and sets `capacity_cook_id` to NULL.

### fulfilment
Kept from fulfilment §6: `reallocateCookDate`, `findCandidates`, `getReallocationForOrder` (ops and admin only). Changed:
```ts
onUnavailabilityDeclared(e: EventPayload['cook.unavailability_declared'], tx: Tx): Promise<RunSummary[]>   // after_commit
onCookSuspended(e: EventPayload['cook.suspended'], tx: Tx): Promise<RunSummary[]>                         // after_commit
onReallocationRequested(e: EventPayload['order.reallocation_requested'], tx: Tx): Promise<RunSummary>     // after_commit
manualAssign(orderId: Uuid, cookId: Uuid, actor: Actor, reason: string): Promise<OrderView>
listRuns(f: { date: BizDate; cookId?: Uuid; status?: RunSummary['status'][] }): Promise<RunSummary[]>   // ops
```
- Was `onCookUnavailable` on event `cook.unavailable` `{dateFrom, dateTo, declaredBy}`. Now the cooks event and payload.
- `requestReallocation` is removed and replaced by the event.
- Capacity: `reassign` replaces the pair `reserve(new)` and `release(old)`.

### delivery
Kept from delivery §6: rider, route, sync, `getTimeline`, `findDelayed`, `listUnassignedOrders`, `progress`, `riderIsAssignedToOrder`. Changed:
```ts
onOrderStatusChanged(e: EventPayload['order.status_changed'], tx: Tx): Promise<void>     // in_tx
listRiders(f: { status?: RiderStatus[]; date: BizDate }): Promise<Array<{ rider: Rider; available: boolean; route: Route|null;
  lastSyncAt: Iso|null; pendingStops: number }>>                                        // ops
```
- Was `onOrderChanged(orderId, change, tx)`, called directly by orders and fulfilment. Now an event handler.
- Effective proof type is `address_delivery_profiles.proof_type ?? identity Address.proofType`. Delivery's ops profile overrides the customer's preference.

### containers
The containers §6 functions are unchanged.
- Was `identity.getDisplayNames`. Now `getCookSafeCustomerViews` for cook views and `getUsers` for admin views.

### ledger
Kept from ledger §6: `post`, `reverse`, `getBalance`, `customerBalances`, `cookPayable`, `handleWebhook`, `recordPayment`, `postCustomerCredit`, `moveCost`, `decideRefund`, `runWeeklyPayouts`, statements and reports. Changed:
```ts
createPaymentOrder(i: { customerId: Uuid; subscriptionId: Uuid; periodId: Uuid; amountPaise: Paise; idempotencyKey: string }, tx?)
  : Promise<{ paymentId: Uuid; gatewayOrderId: string; gateway: string }>         // service-only; caller has checked ownership
chargeDeliveredMeal(i: { orderId: Uuid; payerUserId: Uuid; cookId: Uuid; deliveryDate: BizDate; billedPricePaise: Paise;
  cookPricePaise: Paise; funding: 'prepaid'|'trial' }, tx: Tx): Promise<{ txnId: Uuid; created: boolean }>   // key 'charge:{orderId}'
requestRefund(i: { customerId: Uuid; amountPaise: Paise; source: 'customer_request'|'cancellation'|'ops'; reason: string;
  requestedBy: Uuid|null; idempotencyKey?: string }, tx?): Promise<{ refundId: Uuid }>
runReconciliation(from: BizDate, to: BizDate, orders: Array<{ orderId: Uuid; status: string }>): Promise<ReconRun>  // R3 input from ops job
hashPaymentInstrument(token: string): string                                       // growth trial key
pendingSummary(): Promise<{ refunds: { count: number; amountPaise: Paise }; payouts: { count: number; amountPaise: Paise } }>  // ops
listPayments(customerId: Uuid): Promise<Payment[]>                                     // ops customer 360
```
- Ledger no longer calls orders or subscriptions.
- Was `chargeDeliveredMeal(orderId)` plus `orders.get`. Now the caller passes the charge context. A replacement subsidy applies when `cookPricePaise > billedPricePaise`.
- Was `createPaymentOrder({customerId, subscriptionId, amountPaise})` plus `subscriptions.get`. Was `createPaymentIntent` in subscriptions.
- Was `getBalances` in subscriptions. Now `customerBalances`.
- The `POST /payments/orders` customer route is removed. Payment is started through subscriptions' API.
- The reconciliation admin routes move to ops, which supplies `orders.listForReconciliation`.
- `payments` gains a column `period_id uuid`.

### support
Kept from support §6: `rate`, `getCookRatingStats(cookId)`, `fileComplaint`, `attribute` (pure), `computeCompensation`, `overrideAttribution`, `resolve`, `reject`, `countOpenComplaints`, `getReliabilitySignals`. Changed:
```ts
getCookRatingStatsBulk(cookIds: Uuid[], tx?): Promise<Map<Uuid, { count: number; sum: number }>>   // raw; discovery applies Bayesian (Q20 policy)
listComplaints(f: { status?: ComplaintStatus[]; customerId?: Uuid; cookId?: Uuid; from?: BizDate; to?: BizDate; cursor?: string })
  : Promise<{ items: ComplaintView[]; nextCursor: string|null }>                         // ops
```

### ops (owner spec: ops.md §6)
`getDashboard`, `listExceptions`, `runJob(name, params, trigger)`, `runSlaMonitor`, `runCapacityCheck`, `createPolicyVersion`, `queryAudit`. No other module calls ops.

**Decision: jobs.**
- `job_runs` (owned by ops) is the single record of job runs, and `/ops/jobs/:name/run` is the only real trigger.
- The module-local endpoints become thin aliases of `ops.runJob`: `/admin/jobs/generate-orders`, `/admin/jobs/containers-missing`, `/admin/payouts/runs` and `/admin/reconciliation/runs`. NQ-O1 is decided as "keep as aliases".
- The scheduler calls `runJob(…, {kind:'schedule'})`.
- Orchestrated jobs:
  - `settle-periods`: subscriptions `listPeriodsToSettle`, then orders `getPeriodOrderStats`, then subscriptions `settlePeriod`.
  - `reconciliation`: orders `listForReconciliation`, then ledger `runReconciliation`.
- Was `Record<id, {count, bayesian}>`. Discovery asked for `{count, sum}` through `getCookRatingStats(cookIds)`.
- Support must not call fulfilment (that would be a cycle). It tells that an order was a reallocation from `OrderView.originalCookId`.

## 3. Table ownership
Only the owner reads or writes a table. A foreign key into another module's table is allowed.

| Owner | Tables |
|---|---|
| core | `policies`, `audit_log`, `schema_migrations`, `event_failures` |
| notifications | `notifications`, `alerts` (+ alert events/outbox per notifications.md §4) |
| ops | `job_runs`, `open_questions` |
| identity | `users`, `otp_challenges`, `auth_sessions`, `user_devices`, `addresses`, `dietary_profiles` |
| cooks | `cooks`, `cook_service_pincodes`, `cook_documents`, `cook_unavailability` |
| menus | `menu_items`, `weekly_menus`, `weekly_menu_entries`, `subscription_plans`, `plan_prices` |
| capacity | `cook_capacity_settings`, `cook_day_capacity`, `capacity_reservations` |
| subscriptions | `holidays`, `subscriptions`, `subscription_periods`, `subscription_seats`, `seat_days`, `subscription_pauses` |
| growth | `trial_claims`, `trial_identity_keys`, `referral_codes`, `referrals`, `referral_rewards`, **`growth_customer_facts` (new)** |
| orders | `meal_orders`, `order_events`, `order_generation_runs`, `cook_board_views` |
| fulfilment | `reallocation_runs`, `reallocation_attempts`, `order_reallocations` |
| delivery | `riders`, `rider_availability`, `routes`, `delivery_assignments`, `delivery_otps`, `delivery_proofs`, `package_issues`, `address_delivery_profiles`, `rider_sync_actions` |
| containers | `container_movements`, `container_missing_cases`, views `container_customer_holdings`, `container_rider_holdings` |
| ledger | `ledger_transactions`, `ledger_entries`, view `ledger_account_balances`, `payments` (+`period_id`), `gateway_events`, `refunds`, `refund_allocations`, `payout_runs`, `payouts`, `payout_lines`, `recon_runs`, `recon_discrepancies` |
| support | `ratings`, `complaints`, `complaint_evidence`, `complaint_attributions`, `complaint_compensations`, `complaint_events` |

No table is defined by two specs. Overlaps and naming fixes:
- **`orders(id)` foreign keys.** delivery (`delivery_assignments`, `delivery_otps`) and containers (`container_movements`) reference `orders(id)`, but the table is `meal_orders`. They now reference `meal_orders(id)`.
- **Proof type.** `addresses.proof_type` (identity) overlaps with `address_delivery_profiles.proof_type` (delivery). Both stay: identity holds the customer's preference and delivery holds the ops override (see the delivery section).
- **`subscription_plans`.** Owned by **menus**, despite its name. Subscriptions snapshots the price into `subscription_periods`.

## 4. Mismatch list (caller assumption → resolution)

| # | Caller | Assumed | Resolution |
|---|---|---|---|
| 1 | subscriptions | `Diet` `eggetarian`/`nonveg` | Shared `DietaryTag` (`egg`, `non_veg`, + `no_onion_garlic`) |
| 2 | subscriptions, orders, fulfilment | `capacity.reserve(cook,date,n)→bool`, `release(cook,date,n)` | Ref-based `reserve`/`reserveMany`/`release` (throw on failure); ref = seatId |
| 3 | orders/fulfilment | hold ownership transfer + re-reserve on reallocation | Ref kept for life; new `capacity.reassign` |
| 4 | fulfilment | `capacity.getRemaining` | `getHeadroom` |
| 5 | subscriptions, orders, fulfilment | `cooks.isAvailable`, `servesAddress`, `getCook→{verified}` | `isAvailableOn`, `servesLocation(point)`, `status==='verified'` |
| 6 | fulfilment | `cooks.listServingCooks` | `discovery.findReplacementCandidates` |
| 7 | delivery, containers | `cooks.getKitchenPickupInfo` (missing) | Added to cooks |
| 8 | subscriptions | `menus.planSupportsDiet`, `getPlan→{dietTags,active}` | `isPlanCompatible(plan, person)`, `Plan` type |
| 9 | orders, fulfilment | `menus.checkCompatibility` (missing) | Added as `checkMealCompatibility` |
| 10 | fulfilment | `menus.getMealPrice` | Cheapest compatible plan from candidate |
| 11 | fulfilment | `discovery.rankCooks` | `findReplacementCandidates` |
| 12 | subscriptions | `identity.hashPhone` (missing) | Added |
| 13 | growth | `identity.getPhoneHash/getAddressHash/hashDeviceFingerprint`, `phoneVerified` | `getTrialIdentityKeys`, `Address.addressHash`, added `hashDeviceFingerprint`; phone always verified |
| 14 | delivery | `identity.assertAddressOwner` | `assertAddressUsable` |
| 15 | containers | `identity.getDisplayNames` | `getCookSafeCustomerViews` / `getUsers` |
| 16 | growth | `ledger.hashPaymentInstrument` (missing) | Added |
| 17 | subscriptions | `ledger.createPaymentIntent`, `getBalances`, `compensateLateSkip`, `requestRefund({userId, referenceId})` | `createPaymentOrder`(+periodId, key), `customerBalances`, `post(kind compensation)`, `requestRefund`(+idempotencyKey, tx) |
| 18 | ledger | `subscriptions.get` for ownership | Removed; subscriptions owns payment start |
| 19 | ledger, orders | `chargeDeliveredMeal(orderId)` + `orders.get` | Context passed by orders (cycle break) |
| 20 | ledger | `orders.listForReconciliation` | Kept in orders; called by ops job, passed to `runReconciliation` |
| 21 | ledger → subscriptions | `payment.captured {subscriptionId}` vs handler `{referenceId: periodId}` | Payload carries `periodId` (`payments.period_id`) |
| 22 | growth | `ledger.reverse(txnId,{idempotencyKey,memo})` | `reverse(txnId,{reason,actorId})`, key derived |
| 23 | growth | `policy.version(key)` | `policy.getVersioned` |
| 24 | growth | `subscriptions.hasAny/hasPriorPaid` | Event projection `growth_customer_facts` (cycle break) |
| 25 | subscriptions | `orders.applySeatDayChange` | in_tx event `seat_day.changed` (cycle break) |
| 26 | subscriptions | `orders.sumDeliveredForPeriod/allTerminalForPeriod` | `orders.getPeriodOrderStats` via settlement job |
| 27 | orders | `fulfilment.requestReallocation` | after_commit event `order.reallocation_requested` (cycle break) |
| 28 | orders/fulfilment → delivery | `delivery.onOrderChanged(...)` direct | in_tx event `order.status_changed` (cycle break) |
| 29 | delivery | `orders.transition(id,to,actor,tx,meta)` | orders signature, `opts.data` |
| 30 | delivery | `orders.getDeliveryDetails`, `listForDate`, `assertCustomerOwns` | Added `getDeliveryDetails`, `listOrdersForDate`; ownership via `getOrder` |
| 31 | ledger, support | `orders.get` shape (`serviceDate`, `payerCustomerId`, `customerPricePaise`…) | `getOrder`→`OrderView` mapping in the orders section |
| 32 | discovery | `orders.getCookReliabilityStats` (missing) | Added |
| 33 | discovery | `support.getCookRatingStats(cookIds)→{count,sum}` | `getCookRatingStatsBulk` returns `{count,sum}` |
| 34 | fulfilment | event `cook.unavailable {dateFrom,dateTo,declaredBy}` | `cook.unavailability_declared {startDate,endDate,declaredBy,…}` |
| 35 | all | `audit.write(tx, e)` vs `(e, tx)`; `events.emit(tx, name, p)` | `audit.write(e, tx)`, `events.emit(name, p, tx?)` |
| 36 | subscriptions, ledger, orders, fulfilment | `notify`/`raiseAlert` field names | Given notifications interface; `entityType` |
| 37 | delivery, containers | `notifications.resolveAlert(dedupeKey, …)` | `resolveByDedupeKey`; alert names and severities per the notifications.md §3 mapping |
| 38 | delivery, containers | FK `orders(id)` | `meal_orders(id)` |
| 39 | ops | `subscriptions.settleEndedPeriods`, `ledger.runReconciliation(from,to)` | Orchestrated jobs (see the ops section) |
| 40 | ops | NEW functions in subscriptions, orders, cooks, fulfilment, delivery, support, ledger, identity, growth | Added to the owning specs (see §2) |
| 41 | notifications | `identity.listAdmins` (NEW) | Added; identity's alert call became an event (cycle break) |
| 42 | ops | `policy.list/versions/createVersion/schemaFor`, `audit.query`, `locks.withAdvisoryLock` | Added to core (§1) |

## 5. Events (emitter → listeners)

| Event | Payload | Emitter | Listeners (mode) |
|---|---|---|---|
| `identity.user_created` | `{userId, role}` | identity | notifications (ac) |
| `identity.user_blocked` / `_unblocked` | `{userId, role, reason, actorId}` | identity | subscriptions (ac, policy TBD), ops |
| `identity.otp_abuse_suspected` | `{phoneHash, failures, windowStart}` | identity | ops (ac → `notifyAdmins('ops')`) |
| `cook.submitted` / `cook.verified` / `cook.rejected` | `{cookId, actorId?, reason?}` | cooks | notifications (ac) |
| `cook.suspended` / `cook.reinstated` | `{cookId, actorId, reason}` | cooks | capacity (in_tx), fulfilment (ac, suspended only) |
| `cook.unavailability_declared` | `{cookId, unavailabilityId, startDate, endDate, isShortNotice, declaredRole, declaredBy}` | cooks | capacity (in_tx), fulfilment (ac) |
| `cook.unavailability_cancelled` | `{cookId, unavailabilityId, startDate, endDate}` | cooks | capacity (in_tx) |
| `cook.kitchen_changed` | `{cookId, before, after}` | cooks | ops (ac) |
| `menu.published` | `{cookId, weekStart, menuId}` | menus | subscriptions (ac: notify subscribers) |
| `menu.day_changed` | `{cookId, date, variant, before: Uuid[], after: Uuid[]}` | menus | orders (ac), subscriptions (ac: notify) |
| `plan.price_changed` | `{planId, cookId, oldPaise, newPaise, effectiveFrom}` | menus | subscriptions (ac) |
| `plan.retired` | `{planId, cookId}` | menus | subscriptions (ac) |
| `capacity.changed` / `capacity.full` | `{cookId, date, maxMeals, allocated}` | capacity | ops (ac) |
| `subscription.created` | `{subscriptionId, ownerUserId, cookId, kind}` | subscriptions | growth (in_tx) |
| `subscription.activated` | `{subscriptionId, ownerUserId, cookId, kind, periodId}` | subscriptions | growth (in_tx), notifications |
| `subscription.payment_expired` | `{subscriptionId, periodId, ownerUserId}` | subscriptions | ops (ac) |
| `subscription.cancelled` | `{subscriptionId, ownerUserId, cookId, effectiveDate}` | subscriptions | ops (ac) |
| `seat_day.changed` | `{seatDayId, subscriptionId, orderId: Uuid\|null, change: {kind:'skip',late}\|{kind:'unskip'}\|{kind:'address',addressId}\|{kind:'prefs',diet,allergens,notes}\|{kind:'cancel'}}` | subscriptions | orders (in_tx; no-op if `orderId` null) |
| `payment.captured` | `{paymentId, gatewayPaymentId, customerId, subscriptionId, periodId, amountPaise}` | ledger | subscriptions (ac) |
| `payment.failed` | `{paymentId, customerId, subscriptionId, periodId, reason}` | ledger | subscriptions (ac, notify) |
| `meal.charged` | `{orderId, txnId}` | ledger | ops (ac) |
| `order.status_changed` | `{orderId, from, to, cookId, previousCookId?, deliveryDate, version}` | orders | delivery (in_tx), ops (ac) |
| `order.delivered` | `{orderId, payerUserId, cookId, deliveryDate, funding, deliveredAt, chargeTxnId}` | orders | growth (ac), support (ac, rating prompt) |
| `order.reallocation_requested` | `{orderIds, cookId, date, trigger}` | orders | fulfilment (ac) |
| `fulfilment.run_completed` | `RunSummary` | fulfilment | ops (ac) |
| `growth.trial_claimed` / `growth.referral_qualified` | `{trialId, userId}` / `{referralId}` | growth | ops (ac) |
| `rating.created` | `{cookId, orderId, stars}` | support | discovery (ac, cache invalidation) |

(ac = after_commit.) Alerts and notifications are direct calls to notifications, not events.

## 6. Dependency graph (direct `service.ts` calls only)
```
core ← everything
identity      → core                         (never notifications; uses events)
notifications → core, identity (listAdmins)
cooks         → identity
menus         → cooks
capacity      → cooks
ledger        → (core, notifications only)
growth        → identity, ledger
subscriptions → identity, cooks, menus, capacity, ledger, growth
orders        → identity, cooks, menus, capacity, subscriptions, ledger
containers    → cooks, identity
delivery      → orders, cooks, identity, containers
support       → orders, delivery, ledger, cooks
discovery     → identity, cooks, menus, capacity, orders, support
fulfilment    → orders, discovery, capacity, cooks, menus, subscriptions, identity, support
ops / jobs    → all (orchestrates settlement, reconciliation, generation, payouts)
```
Every module except identity may also call notifications. Topological build order: core, identity, notifications, cooks, menus, capacity, ledger, growth, subscriptions, orders, containers, delivery, support, discovery, fulfilment, ops. The graph has **no cycles**.

**Cycles found in the specs, and how each was broken:**
1. **orders ↔ fulfilment.** orders called `requestReallocation`, and fulfilment called `beginReallocation`/`completeReallocation`. Broken with the after_commit event `order.reallocation_requested`.
2. **orders ↔ subscriptions.** orders called `listSchedulableSeatDays`/`markOrdered`, and subscriptions called `applySeatDayChange` and `sumDelivered…`. Broken with the in_tx event `seat_day.changed`, plus the jobs layer orchestrating settlement.
3. **orders ↔ ledger.** orders called `chargeDeliveredMeal`, and ledger called `orders.get`/`listForReconciliation`. Broken by passing the charge context to ledger and having the ops job supply reconciliation input. No event was needed, because the charge must stay in the same transaction as DELIVERED.
4. **orders ↔ delivery.** delivery called `transition`, and orders and fulfilment called `delivery.onOrderChanged`. Broken with the in_tx event `order.status_changed`.
5. **subscriptions ↔ ledger.** subscriptions called `createPaymentIntent`, and ledger called `subscriptions.get`. Broken by having the caller check ownership and the `payment.captured` event carry `periodId`.
6. **subscriptions ↔ growth.** subscriptions called `claimTrial`, and growth called `hasAnySubscription`/`hasPriorPaidSubscription`. Broken with the `subscription.created`/`subscription.activated` events and the `growth_customer_facts` projection.
7. **Latent cycle orders → fulfilment → discovery → orders.** Removed by #1.
8. **Latent cycle support → fulfilment → discovery → support.** Prevented by forbidding support from calling fulfilment.
9. **capacity ↔ cooks.** Already event-based: cooks events are consumed by capacity in_tx. This is OK.
10. **identity ↔ notifications.** identity raised the `auth.otp_abuse` alert, and notifications needs `identity.listAdmins`. Broken with the after_commit event `identity.otp_abuse_suspected`, which ops handles.
