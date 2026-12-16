# Ops — Specification
Requirements covered: ADM-01, ADM-02, ADM-03, ADM-04, ADM-05, ADM-06, ADM-07, ADM-08, FUL-01, FUL-06, FIN-07, FIN-08, NFR-03, NFR-05, T16
Open questions touched: Q1, Q2, Q8, Q12, Q15, LQ-4, SQ-2, DQ4 (+ NQ-O1..O5 below)

## 1. Purpose
Back-end for the admin app (`app-admin.md`). Ops owns **no business state of other modules**: it aggregates read models (dashboard, exception queue, cook/customer/rider 360 views), delegates every mutation to the owning module's `service.ts`, runs the SLA/capacity monitor jobs, records job runs, administers versioned policies (ADR-06) and exposes the audit log (ADR-11). Admin scopes: `ops` (Rahul's team) and `finance` (Shatakshi); an admin may hold both.

## 2. Functional requirements
| ID | Requirement | Req |
|---|---|---|
| OPS-FR-1 | `GET /ops/dashboard?date` returns all ADM-01 tiles for one service date (default today IST); each tile computed independently, a failing tile returns `{error}` without failing the response. | ADM-01 |
| OPS-FR-2 | Cook management: list/search, 360 view (profile, verification, rating, reliability, capacity utilisation, orders, complaints, unavailability), verify/reject, suspend/reinstate, declare unavailability — all via `cooks` service. | ADM-02, FUL-01 |
| OPS-FR-3 | Customer management: search, 360 view (subscriptions, seat calendar link, balances, payments, complaints, trial/referral), audited phone reveal. Mutations (skip on behalf, cancel order, credit) stay on owning modules' endpoints. | ADM-03 |
| OPS-FR-4 | Rider ops: list with availability and per-rider progress for a date; status change via `delivery`; bulk assignment of unassigned orders to routes (fine-grained route editing stays on `delivery` `/admin/routes*`). | ADM-04 |
| OPS-FR-5 | Exception queue: one ranked list of open alerts + REALLOCATING/UNFULFILLED orders + open complaints, with ack / assign / resolve and an SSE stream. | ADM-05, ADM-06 |
| OPS-FR-6 | Trigger reallocation for a cook/date (optionally selected orders) via `fulfilment.reallocateCookDate`. | ADM-05, FUL-06 |
| OPS-FR-7 | SLA monitor job raises/escalates `delayed_pickup`, `delayed_delivery`, `unassigned_orders`; capacity check raises `capacity_shortage`. | ADM-06, T16 |
| OPS-FR-8 | Policy admin: list keys with current + scheduled versions, linked Q-ID and its status; create new version (validated, audited, never edit/delete history). | ADM-08 |
| OPS-FR-9 | Audit log query with filters and cursor paging. | ADM-07 |
| OPS-FR-10 | Job registry + manual trigger: generate-orders, sla-monitor, capacity-check, containers-missing, settle-periods, payouts, reconciliation; every run recorded in `job_runs`. | ADR-09, FIN-07, FIN-08 |

## 3. Business rules
| ID | Rule |
|---|---|
| OPS-BR-1 | Ops never writes another module's tables. Reads via service exports; mutations via service calls passing `actor = {id, role:'admin', scopes}`. The owning module writes `audit_log` inside its tx. Ops writes `audit_log` itself only for its own mutations (policy versions, job triggers, phone reveal, exception ack/assign/resolve via notifications which audits internally). |
| OPS-BR-2 | Scope gate per endpoint (§10). Admin without required scope → 403 `SCOPE_REQUIRED`; non-admin → 403 `FORBIDDEN`. Endpoints marked `ops|finance` need either. |
| OPS-BR-3 | Dashboard date: any date; today computed with `clock.now()` in Asia/Kolkata (ADR-12). `workingDay` flag from `subscriptions.isWorkingDay(date)`. Results cached 30 s per (date, scopes); cache bypass `?fresh=1`. |
| OPS-BR-4 | Tile definitions (all counts for `date`): `subscriptions.active` = active subs whose period covers date; `meals.byStatus` = orders per status (sum of byStatus = `meals.total`, SKIPPED included as its own key); `cooks` = verified, unavailable-on-date, with-orders; `capacity` = Σ max / Σ allocated over verified cooks, `utilisationPct` = round(allocated×1000/max)/10, null when max = 0; `progress` = delivery.progress(date) + prep counts (CONFIRMED, PREPARING, READY); `delays.current` = findDelayed(date, now) counts (only when date = today, else null), `delays.raised` = alerts of type delayed_* with `details.date = date`; `reallocation` = runs, affected, reallocated, unfulfilled, running; `complaints` = open, critical; `containers` = open cases, boxes; `finance` = pending refunds/payouts (counts for all; `*Paise` amounts only with `finance` scope, else null); `alerts` = open by severity for caller's scopes. |
| OPS-BR-5 | Exception ranking: severity (critical > warning > info), then age (oldest first). Order items: UNFULFILLED → critical; REALLOCATING → warning, critical if `now ≥ pickup window start − fulfilment.short_notice_hours` (SQ-2, Q12). Complaint items: `allergen` → critical, else warning. An order/complaint that already has an open alert on the same entity is nested under that alert (`related[]`), never listed twice. |
| OPS-BR-6 | Delayed pickup (same rule as DEL-BR-13, computed by `delivery.findDelayed`): order assigned, not picked, `now > pickup_window_end + sla.pickup_late_minutes` (Q12 window default 10:30–11:30; NQ-D4 default 30). Delayed delivery: not delivered/failed, `now > promised_end + sla.late_minutes` (Q8, default 30; promise window Q12 12:00–13:30). Severity `warning`; `critical` when lateness ≥ 2 × threshold. Dedupe `delay_pickup:{orderId}` / `delay_delivery:{orderId}`; delivery auto-resolves on pickup/delivery apply. Lateness uses event `occurred_at` (rider offline, ADR-08), never `received_at`. |
| OPS-BR-7 | Unassigned orders: from `pickup.window_start − ops.unassigned_alert_minutes` (default 60, NQ-O2), any order of date in CONFIRMED/PREPARING/READY not on a route → one alert `unassigned_orders` dedupe `unassigned:{date}`, details `{count, orderIds≤50}`; `critical` after pickup window start. Auto-resolved by the monitor when count = 0. |
| OPS-BR-8 | Capacity check (for D+1 after change cutoff, and today): `capacity.verifyIntegrity` non-empty → `capacity_shortage` critical (dedupe `cap_integrity:{date}`); fleet utilisation ≥ `ops.capacity_alert_pct` (default 95) → warning (dedupe `cap_util:{date}`). |
| OPS-BR-9 | SLA monitor runs every `ops.sla_monitor_interval_minutes` (default 5) between 09:00–15:00 IST on working days only; outside → no-op run recorded `skipped`. |
| OPS-BR-10 | Jobs: one row per run in `job_runs`; `run_key` unique. Once-per-date jobs (`generate-orders`, `settle-periods`, `payouts` per periodEnd, `reconciliation` per range) → second trigger returns 409 `JOB_ALREADY_RAN {runId}` unless previous run `failed`. Repeatable jobs (`sla-monitor`, `capacity-check`, `containers-missing`) keyed by minute. Concurrent trigger of same job → 409 `JOB_RUNNING` (Postgres advisory lock, ADR-14). Underlying services are idempotent, so retry after failure is safe. |
| OPS-BR-11 | Policy versions: append-only; `effective_from ≥ now` (no retroactive change, FIN-09 spirit); `expectedVersion` must equal current max version (`VERSION_CONFLICT`); value validated against the key's registered zod schema (`core/policy/schemas.ts`); `reason` 10..500 required. A scheduled (future) version can be cancelled before it takes effect (soft: `cancelled_at`). Each key has `scope` ∈ {ops, finance} and `open_question` (Q-ID). Default scope: finance for `commission.*`, `balance.*`, `payout.*`, `refund.*`, `referral.*`, `trial.*`, `compensation.*`, `late_skip.*`; ops for all others. |
| OPS-BR-12 | Phone numbers masked in all ops responses (`98******10`); full phone only via `POST /ops/customers/:id/reveal-phone` (`ops` scope, reason required, audited `customer.phone_revealed`). Audit query masks phones inside before/after. |
| OPS-BR-13 | Manual reallocation and job triggers during the lunch window (10:00–14:00 IST) are allowed (operational need) but responses carry `warning:'LUNCH_WINDOW'` for UI confirmation (DQ4 freeze applies to deploys, not ops actions). |

## 4. Data model
Ops owns `job_runs` and `open_questions`; `policies` and `audit_log` are `core` tables (shown for the indexes ops queries need).
```sql
CREATE TABLE job_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_name text NOT NULL CHECK (job_name IN ('generate-orders','sla-monitor','capacity-check','containers-missing',
    'settle-periods','payouts','reconciliation')),
  run_key text NOT NULL UNIQUE,                       -- e.g. 'generate-orders:2026-12-17', 'sla-monitor:2026-12-17T11:05'
  business_date date, params jsonb NOT NULL DEFAULT '{}',
  trigger text NOT NULL CHECK (trigger IN ('schedule','manual')),
  actor_id uuid REFERENCES users(id),
  status text NOT NULL CHECK (status IN ('running','succeeded','failed','skipped')),
  result jsonb, error text,
  started_at timestamptz NOT NULL DEFAULT now(), finished_at timestamptz,
  CHECK ((trigger = 'manual') = (actor_id IS NOT NULL)));
CREATE INDEX job_runs_name_started ON job_runs (job_name, started_at DESC);
-- failed runs free the key: retry inserts with run_key || ':retry:' || n

CREATE TABLE open_questions (                         -- seeded from open-questions.md; status edited by ops
  id text PRIMARY KEY,                                -- 'Q8', 'SQ-2', 'NQ-D4'
  title text NOT NULL, status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','ANSWERED')),
  answer_note text, updated_at timestamptz NOT NULL DEFAULT now());

-- core (reference)
-- policies(key text, version int, value jsonb NOT NULL, scope text CHECK (scope IN ('ops','finance')),
--   open_question text REFERENCES open_questions(id), effective_from timestamptz NOT NULL, reason text NOT NULL,
--   created_by uuid, created_at timestamptz DEFAULT now(), cancelled_at timestamptz, PRIMARY KEY (key, version))
-- audit_log(id bigserial, actor_id uuid, actor_role text, action text, entity text, entity_id text,
--   before jsonb, after jsonb, at timestamptz DEFAULT now())
CREATE INDEX IF NOT EXISTS audit_log_entity ON audit_log (entity, entity_id, at DESC);
CREATE INDEX IF NOT EXISTS audit_log_actor ON audit_log (actor_id, at DESC);
CREATE INDEX IF NOT EXISTS audit_log_action_at ON audit_log (action, at DESC);
```

## 5. API
Prefix `/api/v1/ops`. Scope: O = `ops`, F = `finance`, O|F = either. All mutations return the owning module's representation.
| Method | Path | Scope | Request | Response | Errors |
|---|---|---|---|---|---|
| GET | /dashboard | O\|F | `?date&fresh` | `{date, workingDay, generatedAt, tiles:{subscriptions, meals, cooks, capacity, progress, delays, reallocation, complaints, containers, finance, alerts}}` each tile value or `{error:'TILE_UNAVAILABLE'}` | VALIDATION_ERROR |
| GET | /cooks | O | `?status&city&q&cursor&limit≤100` | `{items:[{cook, rating:{count,bayesian}, utilisation7d, openComplaints}], nextCursor}` | — |
| GET | /cooks/:cookId | O | `?from&to` (≤ 31 d) | `{cook, documents, statusHistory, rating, reliability, kitchenFaults, utilisation[], ordersByStatus, unavailability[], complaints[]}` | NOT_FOUND |
| POST | /cooks/:cookId/verification | O | `{decision:'approve'\|'reject', note?, reason?}` (reason 5..300 if reject) | cook | INVALID_STATE, CHECKLIST_INCOMPLETE |
| POST | /cooks/:cookId/suspend · /reinstate | O | `{reason 5..300}` · `{note?}` | cook | INVALID_STATE |
| POST | /cooks/:cookId/unavailability | O | `{startDate, endDate, reason, note, reallocate?: bool=true}` | `{unavailability, warning?}` | as cooks spec |
| GET | /customers | O | `?q(phone last 4 / name / sub id)&cursor` | `{items:[{userId, name, maskedPhone, activeSubs}], nextCursor}` | VALIDATION_ERROR (q < 3 chars) |
| GET | /customers/:customerId | O (balances/payments need F too → else null) | — | `{user(masked), addresses, subscriptions[], balances?, payments?, complaints[], trial, referral}` | NOT_FOUND |
| POST | /customers/:customerId/reveal-phone | O | `{reason 5..200}` | `{phone}` | NOT_FOUND |
| GET | /riders | O | `?date&status` | `[{rider, available, route?:{id,status,stops,done}, lastSyncAt, pendingStops}]` | — |
| POST | /riders/:riderId/status | O | `{status, reason}` | rider | INVALID_STATUS_CHANGE, ROUTE_IN_PROGRESS |
| POST | /routes/assign-unassigned | O | `{date, riderIds: uuid[1..50], strategy:'by_kitchen'}` | `{routes:[{routeId, riderId, assigned}], failed:[{orderId, code}]}` | NO_UNASSIGNED, RIDER_NOT_ACTIVE |
| GET | /exceptions | O\|F | `?date&status=open\|all&type&severity&kind&cursor` | `{items:[{kind:'alert'\|'order'\|'complaint', id, type, severity, status, title, entity, ageSec, occurrenceCount?, assignedTo?, related[]}], nextCursor}` | — |
| GET | /exceptions/stream | O\|F | SSE | `alert.raised`, `alert.updated`, `order.status_changed` (REALLOCATING/UNFULFILLED only) | — |
| POST | /exceptions/:alertId/ack · /assign · /resolve | scope = alert audience | `{note?}` · `{assigneeId}` · `{note 3..500}` | alert | ALERT_NOT_FOUND, ALERT_NOT_OPEN, NOTE_REQUIRED, ASSIGNEE_NOT_ADMIN |
| POST | /reallocations | O | `{cookId, date, orderIds?: uuid[≤200], reason 5..300}` | RunSummary (+`warning?`) | RUN_IN_PROGRESS{runId}, NOT_WORKING_DAY |
| GET | /policies | O\|F | `?scope&q` | `[{key, scope, current:{version,value,effectiveFrom}, scheduled?, openQuestion:{id,title,status}, editable}]` (editable = caller has key scope) | — |
| GET | /policies/:key/versions | O\|F | — | versions[] newest first | POLICY_NOT_FOUND |
| POST | /policies/:key/versions | key scope | `{value, effectiveFrom?, reason, expectedVersion}` | version | POLICY_NOT_FOUND, POLICY_VALUE_INVALID{issues}, EFFECTIVE_FROM_IN_PAST, VERSION_CONFLICT |
| POST | /policies/:key/versions/:version/cancel | key scope | `{reason}` | version | VERSION_ALREADY_EFFECTIVE |
| PATCH | /open-questions/:id | O\|F | `{status, answerNote}` | question | NOT_FOUND |
| GET | /audit | O\|F | `?actorId&entity&entityId&action&from&to&cursor&limit≤200` | `{items:[{id, at, actorId, actorRole, action, entity, entityId, before, after}], nextCursor}` | INVALID_RANGE (> 92 d) |
| GET | /jobs | O\|F | — | `[{name, scope, schedule, lastRun}]` | — |
| GET | /jobs/:jobName/runs | job scope | `?cursor` | runs[] | UNKNOWN_JOB |
| POST | /jobs/:jobName/run | job scope | generate-orders `{date}`; sla-monitor / capacity-check / containers-missing `{date?}`; settle-periods `{date}`; payouts `{periodEnd}`; reconciliation `{from, to}` | 202 `{runId, status}` (sync result when < 10 s: 200 with `result`) | UNKNOWN_JOB, JOB_ALREADY_RAN{runId}, JOB_RUNNING, plus job errors (CUTOFF_NOT_REACHED, NOT_WORKING_DAY, PERIOD_NOT_ENDED) |
Job scopes: `generate-orders`, `sla-monitor`, `capacity-check`, `containers-missing` → O; `settle-periods`, `payouts`, `reconciliation` → F. Module-local job endpoints (`/admin/jobs/generate-orders`, `/admin/jobs/containers-missing`, `/admin/payouts/runs`, `/admin/reconciliation/runs`) become thin aliases of `ops.runJob` so `job_runs` is the single record (NQ-O1).

## 6. Service interface
```ts
export type JobName = 'generate-orders'|'sla-monitor'|'capacity-check'|'containers-missing'|'settle-periods'|'payouts'|'reconciliation';
export function getDashboard(date: string, actor: Actor, opts?: { fresh?: boolean }): Promise<Dashboard>;
export function listExceptions(f: ExceptionFilter, actor: Actor): Promise<{ items: ExceptionItem[]; nextCursor: string|null }>;
export function runJob(name: JobName, params: Record<string, unknown>, trigger: { kind: 'schedule' } | { kind: 'manual'; actor: Actor }): Promise<JobRun>;
export function runSlaMonitor(date: string, now: Date): Promise<{ raised: number; updated: number; resolved: number }>;
export function runCapacityCheck(date: string): Promise<{ raised: number }>;
export function createPolicyVersion(key: string, i: { value: unknown; effectiveFrom?: Date; reason: string; expectedVersion: number }, actor: Actor): Promise<PolicyVersion>;
export function queryAudit(f: AuditFilter): Promise<{ items: AuditEntry[]; nextCursor: string|null }>;
```
Scheduler (ADR-09) calls `runJob(..., {kind:'schedule'})`; no other module calls ops.

### 6.1 Dependencies (external service functions)
`NEW` = not yet in the owning spec; must be added there.
| Module | Function | Used for |
|---|---|---|
| subscriptions | `isWorkingDay(date)`, settle-periods job = `listPeriodsToSettle(date)` → `orders.getPeriodOrderStats(periodIds)` → `settlePeriod(periodId, stats, tx)` (was `settleEndedPeriods`; docs/contracts.md); NEW `countActive(date) → {subscriptions, seats}`, `listForUser(userId) → SubscriptionSummary[]` | dashboard, customer 360, job |
| orders | `generateOrders(date)`, `getOrder(id)`; NEW `countByStatus(date) → Record<OrderStatus, number>`, `listForDate(date, {statuses, cursor})` (already assumed by delivery), `getPeriodOrderStats`, `listForReconciliation` | tiles, exceptions, job |
| cooks | `getCook`, `getCooks`, `getUnavailableOn`, `listUnavailability`, `declareUnavailability`; NEW `listCooks({status, city, q, cursor})`, `countByStatus()`, `verify/reject/suspend/reinstate(cookId, actor, note)`, `getStatusHistory(cookId)` | ADM-02 |
| capacity | `getUtilisation({from,to,cookIds?})`, `verifyIntegrity({from,to})` | tiles, capacity check |
| fulfilment | `reallocateCookDate({cookId,date,trigger:'manual',orderIds,actorId})`; NEW `listRuns({date, cookId?, status?})` | OPS-FR-6, tile |
| delivery | `progress(date)`, `findDelayed(date, now)`, `listUnassignedOrders(date)`, `listAvailableRiders(date)`, `setRiderStatus`, `createRoute`, `assignOrders`; NEW `listRiders({status, date}) → [{rider, available, route?, lastSyncAt, pendingStops}]` | ADM-04, SLA |
| containers | `missingSummary()`, `detectMissing(date, now)` | tile, job |
| support | `countOpenComplaints({severity?})`, `getCookRatingStatsBulk`, `getReliabilitySignals`; NEW `listComplaints({status, customerId?, cookId?, from?, to?})` | tiles, exceptions, 360 |
| ledger | `customerBalances`, `customerStatement`, `runWeeklyPayouts(periodEnd, actorId)`, `runReconciliation(from, to, orders.listForReconciliation(from,to))` (ops supplies R3 input); NEW `pendingSummary() → {refunds:{count,amountPaise}, payouts:{count,amountPaise}}`, `listPayments(customerId)` | tiles, 360, jobs |
| identity | `getUser`, `getUsers`, `getAddress`; NEW `searchUsers({role, q, cursor})`, `listAdmins(scope)` | ADM-03, assign |
| growth | NEW `getCustomerGrowthSummary(userId) → {trial, referral}` | customer 360 |
| notifications | `raiseAlert`, `ackAlert`, `resolveAlert`, `assignAlert`, `resolveByDedupeKey`, `listAlerts`, `countOpenAlerts` | queue, monitors |
| core | `policy.get/list/versions/createVersion/schemaFor`, `audit.write/query`, `clock.now`, `db.tx`, `events.on`, `locks.withAdvisoryLock` | — |

## 7. Events / notifications / alerts emitted
| Output | When |
|---|---|
| alert `delayed_pickup` / `delayed_delivery` (warning→critical) dedupe `delay_pickup:{orderId}` / `delay_delivery:{orderId}` | OPS-BR-6 |
| alert `unassigned_orders` dedupe `unassigned:{date}`; auto-resolve when 0 | OPS-BR-7 |
| alert `capacity_shortage` dedupe `cap_integrity:{date}` / `cap_util:{date}` | OPS-BR-8 |
| alert `unassigned_orders` (subtype `job_failed`) critical, dedupe `job:{jobName}:{date}` | job run `failed` (NQ-N2) |
| event `policy.changed {key, version, effectiveFrom}` | new version (core cache invalidation) |
| SSE fan-out of `alert.*` and order status events | stream |

## 8. Validations
Dates `YYYY-MM-DD`, ranges ≤ 31 d (cook view) / ≤ 92 d (audit); uuids validated; `limit` caps as table; `reason` lengths as table; `value` per key schema (e.g. `sla.late_minutes` int 0..240, `commission.percent` number 0..50, money keys integer paise ≥ 0); `effectiveFrom` ISO with offset; `riderIds` unique.

## 9. Error handling
| Code | HTTP |
|---|---|
| VALIDATION_ERROR, INVALID_RANGE, NOTE_REQUIRED | 400 |
| FORBIDDEN, SCOPE_REQUIRED | 403 |
| NOT_FOUND, POLICY_NOT_FOUND, ALERT_NOT_FOUND, UNKNOWN_JOB | 404 |
| VERSION_CONFLICT, JOB_ALREADY_RAN, JOB_RUNNING, RUN_IN_PROGRESS, ALERT_NOT_OPEN, VERSION_ALREADY_EFFECTIVE, NO_UNASSIGNED | 409 |
| POLICY_VALUE_INVALID, EFFECTIVE_FROM_IN_PAST, ASSIGNEE_NOT_ADMIN | 422 |
Errors from delegated services pass through unchanged (code + status). Job execution failure → run `failed` with `error`, HTTP 200/202 carrying the run (the trigger succeeded).

## 10. Permissions
All routes: `role = admin` (JWT) + scope as §5 table. `GET /customers/:id` strips `balances`/`payments` without `finance`; dashboard `finance` tile amounts null without `finance`. Exception ack/assign/resolve require the scope equal to the alert's `audience_scope`; order/complaint items act via their own modules. Policy write requires the key's scope (read is O|F). Audit read O|F. Rate limit 60 req/min per admin on mutations.

## 11. Edge cases
- Dashboard for a holiday/weekend: `workingDay:false`, tiles still computed (likely zeros).
- One downstream service throws (e.g. ledger down): only that tile `TILE_UNAVAILABLE`; logged with tile name.
- Late rider sync shows pickup was on time: delivery resolves `delay_pickup`; next monitor run does not re-raise (findDelayed uses occurred_at).
- Policy version created with future `effectiveFrom`, then another created before it takes effect → `expectedVersion` must be the scheduled one; both kept; `policy.get(key, at)` picks max version with `effective_from ≤ at` and not cancelled.
- Two admins trigger reallocation for same cook/date → second gets `RUN_IN_PROGRESS` with runId.
- `assign-unassigned` racing with manual delivery edits → per-order failures reported, others applied.
- Admin's scope removed mid-session → next request 403 (scopes read from JWT; 15-min token, ADR-07; NQ-O4).

## 12. Acceptance criteria
- OPS-AC-1 Given orders for D in 6 statuses, When `GET /dashboard?date=D`, Then `meals.byStatus` equals per-status counts and sums to `meals.total`.
- OPS-AC-2 Given an ops-only admin, When calling `POST /jobs/payouts/run` or `POST /policies/commission.percent/versions`, Then 403 `SCOPE_REQUIRED` and no `job_runs`/policy row.
- OPS-AC-3 Given a finance admin creates a policy version, Then a new version row and an `audit_log` row (`policy.version_created`, before/after) are committed in one tx; previous versions unchanged.
- OPS-AC-4 Given an assigned order whose pickup window ended 31 min ago (threshold 30), When the SLA monitor runs twice, Then exactly one open `delayed_pickup` alert exists with `occurrence_count = 2`.
- OPS-AC-5 Given an UNFULFILLED order with an open `replacement_failed` alert, When listing exceptions, Then the order appears only inside that alert's `related[]`.
- OPS-AC-6 Given generate-orders succeeded for D, When triggered again, Then 409 `JOB_ALREADY_RAN` with the prior runId.
- OPS-AC-7 Given ops verifies a cook via ops, Then cook status is `verified` and `audit_log` has exactly one row for it (written by cooks module).

### Open questions (module)
- NQ-O1 Retire module-local job endpoints in favour of `/ops/jobs/*`?
- NQ-O2 Unassigned alert lead time (default 60 min before pickup window).
- NQ-O3 Should ops (without finance) see customer balances in the 360 view for support calls? Default no.
- NQ-O4 Immediate scope revocation (token blacklist) needed? Default no (15-min expiry).
- NQ-O5 Rider creation by ops (app-admin "create rider") vs self-registration via OTP; default self-register + ops activation.
