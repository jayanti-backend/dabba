# Notifications — Specification
Requirements covered: ADM-06, COK-10, FUL-05, FUL-06, CUS-15, RID-05, NFR-03, NFR-05
Open questions touched: Q8, Q12, Q15, DQ2, DQ6 (+ NQ-N1..N4 below)

## 1. Purpose
One place for (a) the per-user **in-app inbox** (customer, cook, rider, admin) and (b) **ops alerts** — typed, severity-ranked, deduplicated problems that the 3-person ops team must see before a customer calls (T16, ADR-10). External channels (SMS / WhatsApp / push) sit behind an adapter interface; MVP ships the in-app inbox + a console adapter. This module stores and routes messages; it decides no business rule. It is a leaf module (depends on `core` only).

## 2. Functional requirements
| ID | Requirement | Req |
|---|---|---|
| NTF-FR-1 | `notify` stores one inbox row for a user inside the caller's tx (if given) and queues external-channel deliveries that run only after commit. | COK-10, FUL-05 |
| NTF-FR-2 | Every role can list its own inbox (paged, newest first, unread filter), get unread count, mark one / all read. | COK-10, CUS-15 |
| NTF-FR-3 | `raiseAlert` creates an alert of a canonical `AlertType` with severity, entity and message; with `dedupeKey` an open (not resolved) alert with the same key is updated instead of duplicated. | ADM-06 |
| NTF-FR-4 | Alerts move `open → acknowledged → resolved` (or `open → resolved`); each step records actor, time, note and writes `audit_log` in the same tx. | ADM-07, NFR-05 |
| NTF-FR-5 | A newly created `critical` alert (or one escalated to critical) also notifies every active admin of the alert's audience scope via inbox. | ADM-06 |
| NTF-FR-6 | Alert changes are published as in-process events for the ops exception stream (SSE, owned by ops). | ADM-05 |
| NTF-FR-7 | Channel adapter interface + console adapter; failed sends retried with backoff, never block or roll back the business tx. | ADR-10 |
| NTF-FR-8 | Alerts have an audience scope: `financial_discrepancy` → `finance`; all other types → `ops`. | NFR-03 |

## 3. Business rules
| ID | Rule |
|---|---|
| NTF-BR-1 | `AlertType` is closed: `cook_unavailable, capacity_shortage, unassigned_orders, replacement_failed, delayed_pickup, delayed_delivery, failed_delivery, missing_containers, complaint, allergen_breach, financial_discrepancy`. Unknown type → `VALIDATION_ERROR` (programming error, fails tests). |
| NTF-BR-2 | Dedupe: if `dedupeKey` given and an alert with that key has status ∈ {open, acknowledged} → no new row: `occurrence_count += 1`, `last_raised_at = now`, `message`/`details` replaced with latest, severity raised to max(old, new) (never lowered); returns `{alertId, created:false}`. Status is **not** reset (an acknowledged alert stays acknowledged unless severity rises, in which case it reopens to `open`). After resolution the same key creates a new row. Enforced by partial unique index + `INSERT … ON CONFLICT DO UPDATE` (race-safe). |
| NTF-BR-3 | Without `dedupeKey` every call creates a row. Modules SHOULD pass keys of form `<kind>:<entityId>[:<date>]` (e.g. `delay_pickup:{orderId}`, `realloc:{cookId}:{date}`, `containers:{customerId}:{cookId}`). |
| NTF-BR-4 | Severity order `info < warning < critical`. Legacy severities in other specs map `low→info`, `medium→warning`, `high→critical` (NQ-N1). |
| NTF-BR-5 | Resolve requires a note when actor is a human (`note` 3..500); system auto-resolve (`actorId = null` via `resolveByDedupeKey`) records note `auto`. Resolving a resolved alert is a no-op returning the alert (idempotent). Ack of a resolved alert → `ALERT_NOT_OPEN`. |
| NTF-BR-6 | Inbox rows are immutable except `read_at`. A user can only read/mark their own rows (ownership by `user_id = req.user.id`; foreign id → `NOT_FOUND`, never 403, to avoid id probing). |
| NTF-BR-7 | Message content must respect NFR-03: callers never put another party's phone/full address in `title`/`body`; cook-facing messages use first name only. Console adapter redacts digit runs ≥ 10 (phones). |
| NTF-BR-8 | External channels to use: policy `notifications.external_channels` (default `["console"]` in dev/test, `[]` in prod until Q18-like provider decision NQ-N3). In-app inbox is always on. |
| NTF-BR-9 | Delivery retry: up to `notifications.max_attempts` (default 5), backoff 1, 2, 4, 8, 16 min; after last failure status `failed` (no alert storm: one `info` log line). |
| NTF-BR-10 | Retention: inbox rows older than `notifications.retention_days` (default 90, DQ6) deleted by housekeeping; alerts never deleted (audit). |

Canonical mapping of alert names used in other specs (`details.subtype` keeps the original name):
| Other spec name | AlertType |
|---|---|
| `REALLOCATION_ESCALATED` (fulfilment) | `replacement_failed` |
| `COOK_UNAVAILABLE_IMPACT`, `cook.short_notice_unavailability` | `cook_unavailable` |
| `ALLERGEN_CHANGE_AFTER_PREP` (orders), `allergen_breach` (support) | `allergen_breach` |
| `PREP_NOT_STARTED` (orders) | `delayed_pickup` |
| `ORDER_GENERATION_FAILED` (orders), `rider_unavailable` (delivery) | `unassigned_orders` (NQ-N2) |
| `delivery_exception`, `sync_conflict`, `failed_delivery` (delivery) | `failed_delivery` (except `rider_negative` containers → `missing_containers`) |
| `complaint_review`, `kitchen_fault_repeat` (support) | `complaint` |
| `payout_failed` (ledger) | `financial_discrepancy` |
| `cook.pending_verification`, `cook.kitchen_changed`, `auth.otp_abuse` | not alerts → `notifyAdmins('ops', …)` inbox (NQ-N2) |

## 4. Data model
```sql
CREATE TABLE notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id),
  type text NOT NULL CHECK (type ~ '^[A-Za-z][A-Za-z0-9_.]{0,63}$'),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
  entity_type text, entity_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz);
CREATE INDEX notifications_user_created ON notifications (user_id, created_at DESC);
CREATE INDEX notifications_user_unread ON notifications (user_id) WHERE read_at IS NULL;

CREATE TABLE notification_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id uuid NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  channel text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed','skipped')),
  attempts int NOT NULL DEFAULT 0, next_attempt_at timestamptz NOT NULL DEFAULT now(),
  last_error text, provider_ref text, sent_at timestamptz,
  UNIQUE (notification_id, channel));
CREATE INDEX notification_deliveries_due ON notification_deliveries (next_attempt_at) WHERE status = 'pending';

CREATE TABLE alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL CHECK (type IN ('cook_unavailable','capacity_shortage','unassigned_orders','replacement_failed',
    'delayed_pickup','delayed_delivery','failed_delivery','missing_containers','complaint','allergen_breach','financial_discrepancy')),
  severity text NOT NULL CHECK (severity IN ('info','warning','critical')),
  audience_scope text NOT NULL CHECK (audience_scope IN ('ops','finance')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','acknowledged','resolved')),
  entity_type text NOT NULL, entity_id text NOT NULL,
  message text NOT NULL CHECK (char_length(message) BETWEEN 1 AND 500),
  details jsonb NOT NULL DEFAULT '{}',
  dedupe_key text CHECK (dedupe_key IS NULL OR char_length(dedupe_key) <= 200),
  occurrence_count int NOT NULL DEFAULT 1 CHECK (occurrence_count >= 1),
  first_raised_at timestamptz NOT NULL DEFAULT now(), last_raised_at timestamptz NOT NULL DEFAULT now(),
  assigned_to uuid REFERENCES users(id),
  acknowledged_by uuid REFERENCES users(id), acknowledged_at timestamptz,
  resolved_by uuid REFERENCES users(id), resolved_at timestamptz, resolution_note text,
  CHECK ((status = 'resolved') = (resolved_at IS NOT NULL)));
CREATE UNIQUE INDEX alerts_dedupe_open ON alerts (dedupe_key) WHERE dedupe_key IS NOT NULL AND status <> 'resolved';
CREATE INDEX alerts_open_queue ON alerts (audience_scope, severity, last_raised_at DESC) WHERE status <> 'resolved';
CREATE INDEX alerts_entity ON alerts (entity_type, entity_id);

CREATE TABLE alert_events (
  id bigserial PRIMARY KEY, alert_id uuid NOT NULL REFERENCES alerts(id),
  kind text NOT NULL CHECK (kind IN ('raised','reraised','escalated','acknowledged','assigned','resolved','reopened')),
  actor_id uuid, note text, at timestamptz NOT NULL DEFAULT now());
```
`entity_id` is text (some entities are composite, e.g. `{cookId}:{date}`).

## 5. API
Prefix `/api/v1`. Inbox endpoints are identical for every role (`customer|cook|rider|admin`). Alert HTTP endpoints are exposed by **ops** (`/ops/exceptions/*`, see `ops.md`) and call §6.
| Method | Path | Role | Request | Response | Errors |
|---|---|---|---|---|---|
| GET | /notifications | any auth | `?unread=bool&cursor&limit(1..50, def 20)` | `{items:[{id,type,title,body,entityType,entityId,createdAt,readAt}], nextCursor}` | VALIDATION_ERROR |
| GET | /notifications/unread-count | any auth | — | `{count}` | — |
| POST | /notifications/:id/read | any auth (owner) | — | notification (idempotent: keeps first `readAt`) | NOT_FOUND |
| POST | /notifications/read-all | any auth | `{before?: ISO}` | `{updated}` | — |

## 6. Service interface
```ts
export type AlertType = 'cook_unavailable'|'capacity_shortage'|'unassigned_orders'|'replacement_failed'|'delayed_pickup'
  |'delayed_delivery'|'failed_delivery'|'missing_containers'|'complaint'|'allergen_breach'|'financial_discrepancy';
export type Severity = 'info'|'warning'|'critical';
export function notify(userId: string, n: { type: string; title: string; body: string; entityType?: string; entityId?: string }, tx?: Tx): Promise<void>;
export function raiseAlert(a: { type: AlertType; severity: 'info'|'warning'|'critical'; entityType: string; entityId: string;
  message: string; details?: object; dedupeKey?: string }, tx?: Tx): Promise<{ alertId: string; created: boolean }>;
export function ackAlert(alertId: string, actorId: string, note?: string): Promise<Alert>;      // ALERT_NOT_FOUND, ALERT_NOT_OPEN
export function resolveAlert(alertId: string, actorId: string, note?: string): Promise<Alert>;  // NOTE_REQUIRED for humans
// Additional exports
export function resolveByDedupeKey(dedupeKey: string, actorId: string|null, note?: string, tx?: Tx): Promise<{ resolved: boolean }>; // delivery, containers auto-resolve
export function assignAlert(alertId: string, assigneeId: string, actorId: string): Promise<Alert>;
export function notifyAdmins(scope: 'ops'|'finance', n: Parameters<typeof notify>[1], tx?: Tx): Promise<void>;
export function listAlerts(f: { status?: ('open'|'acknowledged'|'resolved')[]; types?: AlertType[]; severity?: Severity[];
  scopes: ('ops'|'finance')[]; entityType?: string; entityId?: string; raisedFrom?: Date; raisedTo?: Date; cursor?: string; limit?: number }): Promise<{ items: Alert[]; nextCursor: string|null }>;
export function countOpenAlerts(scopes: ('ops'|'finance')[]): Promise<Record<Severity, number>>;
export function getAlert(alertId: string): Promise<Alert & { events: AlertEvent[] }>;
export function dispatchDue(now: Date): Promise<{ sent: number; failed: number }>;              // job, every minute
export interface ChannelAdapter { readonly name: string;                                        // 'console' | 'sms' | 'whatsapp' | 'push'
  send(m: { userId: string; type: string; title: string; body: string; entityType?: string; entityId?: string }): Promise<{ ok: true; providerRef?: string } | { ok: false; error: string; retryable: boolean }>; }
export class ConsoleAdapter implements ChannelAdapter {}  // pino info line {channel:'console', userId, type, title, body(redacted)}; always ok
export function registerAdapter(a: ChannelAdapter): void;   // at boot; tests inject a FakeAdapter
```
`ackAlert`/`resolveAlert`/`assignAlert` open their own tx and write `audit_log` (`alert.ack|resolve|assign`, before/after status) in it. Dependencies: `core` only (`db.tx`, `audit.write`, `policy.get`, `clock.now`, `events.emit`), plus `identity`-owned `users` table FK (read via SQL join on `users.role/scopes` for `notifyAdmins` is **not** allowed — uses `identity.listAdmins(scope)` NEW, see ops dependency list).

## 7. Events / notifications / alerts emitted
| Event | When | Payload |
|---|---|---|
| `alert.raised` | new row (after commit) | `{alertId, type, severity, audienceScope}` |
| `alert.updated` | reraise / escalate / ack / assign / resolve (after commit) | `{alertId, status, severity, occurrenceCount}` |
| notify `ALERT_CRITICAL` | NTF-FR-5 | each admin with the audience scope |

## 8. Validations
`title` 1..120, `body` 1..1000, `type` regex as DDL, `entityId` uuid when `entityType` given (inbox); alert `message` 1..500, `entityType` 1..40, `entityId` 1..100, `details` JSON ≤ 8 KB, `dedupeKey` ≤ 200; `note` ≤ 500; inbox `limit` 1..50; all via zod at service boundary (not only HTTP).

## 9. Error handling
| Code | HTTP | When |
|---|---|---|
| VALIDATION_ERROR | 400 | bad input / unknown AlertType or severity |
| NOT_FOUND | 404 | inbox id not owned or missing |
| ALERT_NOT_FOUND | 404 | unknown alert |
| ALERT_NOT_OPEN | 409 | ack/assign on resolved alert |
| NOTE_REQUIRED | 400 | human resolve without note |
| USER_NOT_FOUND | 422 | `notify` to unknown user (FK) — throws inside caller's tx so caller decides |
Channel adapter errors are never thrown to callers (logged + retried).

## 10. Permissions
Inbox: authenticated user, own rows only (`WHERE user_id = $me`). Alerts: no HTTP here; ops endpoints enforce `admin` + scope matching `audience_scope`. Service callers (`raiseAlert`, `notify`) are trusted server code.

## 11. Edge cases
- Concurrent `raiseAlert` with same key → exactly one row, `occurrence_count` = number of calls (ON CONFLICT).
- `raiseAlert` inside a tx that rolls back → no alert, no event, no channel send.
- Alert raised for an entity already resolved by late rider sync → delivery calls `resolveByDedupeKey` (no-op if none open).
- Ack then severity escalation → reopens (`open`), `alert_events.kind='escalated'`.
- Admin loses scope after assignment → alert stays assigned; listing filters by current scopes.
- Inbox flood (e.g. 2 000 `ORDERS_CONFIRMED`) — insert is per user, O(1); no fan-out cap needed at NFR-06 scale.

## 12. Acceptance criteria
- NTF-AC-1 Given an open alert with key K, When `raiseAlert` is called again with K, Then no new row is created, `occurrence_count` is 2 and the result is `{created:false}` with the same `alertId`.
- NTF-AC-2 Given a resolved alert with key K, When raised again with K, Then a new alert row is created (`created:true`).
- NTF-AC-3 Given `notify` inside a tx that rolls back, Then no inbox row and no delivery is sent.
- NTF-AC-4 Given user A, When A calls `POST /notifications/{B's id}/read`, Then 404 and B's row is unchanged.
- NTF-AC-5 Given a critical alert is created, Then every active admin with the audience scope gets an `ALERT_CRITICAL` inbox row; finance-only admins do not for ops alerts.
- NTF-AC-6 Given an ops admin resolves an alert with a note, Then status `resolved`, `resolved_by` set and an `audit_log` row exists in the same tx.
- NTF-AC-7 Given the console adapter throws, Then the business tx still commits and the delivery is retried per NTF-BR-9.

### Open questions (module)
- NQ-N1 Severity mapping of `high`/`medium` used in other specs (default `high→critical`).
- NQ-N2 Job/system failures and security events have no AlertType; default mapping above, or extend the enum?
- NQ-N3 Which external channel first (WhatsApp vs SMS), opt-in/consent and quiet hours?
- NQ-N4 Re-notify cadence for unacknowledged critical alerts (default none).
