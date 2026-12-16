# Capacity — Specification
Requirements covered: COK-04, COK-05, FUL-04, CUS-01 (remaining capacity), ADM-01 (utilisation), ADM-02, NFR-01, NFR-10
Open questions touched: Q1 (scale), Q12 (working days — callers pass dates), Q10 (replacement uses same reserve)

## 1. Purpose
Per-cook, per-date meal capacity and the **only** path to allocate it (ADR-03). Guarantees `allocated ≤ max_meals` under any concurrency via a DB `CHECK` plus a single conditional `UPDATE`. Subscriptions, trial, and fulfilment (reallocation) all call `capacity.reserve*()` — no other module touches these tables.

## 2. Functional requirements
| ID | Requirement | Req IDs |
|----|-------------|---------|
| CAP-FR-1 | Cook sets a default daily capacity and per-date overrides; can clear an override. | COK-04 |
| CAP-FR-2 | Atomic reserve of `qty` meals for (cook, date) tied to a reference (`ref_type`, `ref_id`); idempotent per (ref, date). | COK-05, FUL-04 |
| CAP-FR-3 | All-or-nothing multi-date reserve (subscription term) with per-date failure report; option to skip blocked dates. | COK-05 |
| CAP-FR-4 | Release by reference (single date or range); idempotent; never double-decrements. | COK-05 |
| CAP-FR-5 | Lowering `max_meals` (override or default) below `allocated` is rejected. | COK-05, ADR-03 |
| CAP-FR-6 | Dates are blocked/unblocked when the cook is unavailable/suspended (event-driven, same tx); reserve on blocked date fails. | FUL-01, FUL-04 |
| CAP-FR-7 | Headroom and utilisation reads for discovery, cook app, ops dashboard. | CUS-01, ADM-01 |
| CAP-FR-8 | Invariant check: `allocated = Σ qty of held reservations` per (cook, date); drift raises alert. | NFR-01 |

## 3. Business rules
| ID | Rule |
|----|------|
| CAP-BR-1 | **Never exceed capacity** (T7): enforced by `CHECK (allocated <= max_meals)` and the conditional UPDATE; app code never reads-then-writes capacity. |
| CAP-BR-2 | Only the cook changes her capacity. Ops has read-only access (T7 "never push more"; ops cannot raise it on her behalf). |
| CAP-BR-3 | Effective max for a date = override row if `is_override`, else `default_max_meals`. Rows materialise lazily on first reserve/override. Default change rewrites future non-override materialised rows; if any such row has `allocated > new default` the whole change is rejected with the dates listed. |
| CAP-BR-4 | Reserve requires: cook `verified` (`cooks.assertCookActive`), date ≥ today (IST), date not blocked, capacity settings exist. |
| CAP-BR-5 | Release allowed for date ≥ today; past dates are history and immutable. Release on a blocked date is allowed (fulfilment moves orders off it). |
| CAP-BR-6 | Idempotency: at most one `held` reservation per (`ref_type`, `ref_id`, `date`). Replaying the same reserve returns the existing reservation without incrementing; same ref with different cook or qty → `RESERVATION_CONFLICT`. |
| CAP-BR-7 | Multi-date operations lock rows in ascending `(cook_id, date)` order to avoid deadlocks; callers wrap cross-cook work (reserve B + release A) in `db.tx` which retries on `40P01`/`40001` up to 3 times. |
| CAP-BR-8 | `reserve` runs inside a SAVEPOINT; on failure the savepoint is rolled back so the caller's transaction stays usable (fulfilment tries the next candidate). |
| CAP-BR-9 | Blocking does not release reservations; fulfilment releases each affected order's reservation as it reallocates. Unblock restores reservability only. |
| CAP-BR-10 | Which dates to reserve (working days, Q12; pause/skip semantics, Q2) is decided by callers; capacity is date-agnostic. |

## 4. Data model
```sql
CREATE TABLE cook_capacity_settings (
  cook_id           uuid PRIMARY KEY REFERENCES cooks(id),
  default_max_meals integer NOT NULL CHECK (default_max_meals BETWEEN 0 AND 200),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE cook_day_capacity (
  cook_id      uuid NOT NULL REFERENCES cooks(id),
  date         date NOT NULL,
  max_meals    integer NOT NULL CHECK (max_meals BETWEEN 0 AND 200),
  allocated    integer NOT NULL DEFAULT 0 CHECK (allocated >= 0),
  is_override  boolean NOT NULL DEFAULT false,
  blocked      boolean NOT NULL DEFAULT false,
  block_source text CHECK (block_source IN ('unavailability','suspension')),
  block_ref    uuid,                                 -- unavailability id (null for suspension)
  updated_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (cook_id, date),
  CONSTRAINT cdc_allocated_le_max CHECK (allocated <= max_meals),
  CONSTRAINT cdc_block_consistent CHECK (blocked = (block_source IS NOT NULL))
);
CREATE INDEX cdc_date_idx ON cook_day_capacity (date);

CREATE TABLE capacity_reservations (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cook_id        uuid NOT NULL,
  date           date NOT NULL,
  qty            integer NOT NULL CHECK (qty BETWEEN 1 AND 20),
  ref_type       text NOT NULL CHECK (ref_type IN ('subscription_seat','trial','order')),
  ref_id         uuid NOT NULL,
  status         text NOT NULL DEFAULT 'held' CHECK (status IN ('held','released')),
  release_reason text CHECK (release_reason IN ('skip','pause','cancel','reallocated','unfulfilled','expired','other')),
  created_at     timestamptz NOT NULL DEFAULT now(),
  released_at    timestamptz,
  FOREIGN KEY (cook_id, date) REFERENCES cook_day_capacity (cook_id, date),
  CONSTRAINT capres_release_consistent CHECK ((status = 'released') = (released_at IS NOT NULL))
);
CREATE UNIQUE INDEX capres_one_held ON capacity_reservations (ref_type, ref_id, date) WHERE status = 'held';
CREATE INDEX capres_cook_date_held ON capacity_reservations (cook_id, date) WHERE status = 'held';
```

### Core SQL (normative)
```sql
-- reserve(cook,date,qty,ref) — inside SAVEPOINT
INSERT INTO cook_day_capacity (cook_id, date, max_meals)
  SELECT $1, $2, default_max_meals FROM cook_capacity_settings WHERE cook_id = $1
ON CONFLICT (cook_id, date) DO NOTHING;
INSERT INTO capacity_reservations (cook_id, date, qty, ref_type, ref_id)
  VALUES ($1,$2,$3,$4,$5)
ON CONFLICT (ref_type, ref_id, date) WHERE status = 'held' DO NOTHING RETURNING id;
  -- no row → load existing held row: same cook & qty → return it (replay); else RESERVATION_CONFLICT
UPDATE cook_day_capacity SET allocated = allocated + $3, updated_at = now()
 WHERE cook_id = $1 AND date = $2 AND NOT blocked AND allocated + $3 <= max_meals
RETURNING max_meals, allocated;
  -- 0 rows → ROLLBACK TO SAVEPOINT; diagnose: no row → CAPACITY_NOT_CONFIGURED,
  --          blocked → COOK_UNAVAILABLE, else CAPACITY_EXHAUSTED

-- release(ref,date)
UPDATE capacity_reservations SET status='released', released_at=now(), release_reason=$4
 WHERE ref_type=$1 AND ref_id=$2 AND date=$3 AND status='held' RETURNING cook_id, qty;
UPDATE cook_day_capacity SET allocated = allocated - $qty, updated_at = now()
 WHERE cook_id = $cook AND date = $3;            -- only if a row was returned above

-- setOverride(cook,date,max)
INSERT INTO cook_day_capacity (cook_id, date, max_meals, is_override) VALUES ($1,$2,$3,true)
ON CONFLICT (cook_id, date) DO UPDATE SET max_meals = EXCLUDED.max_meals, is_override = true, updated_at = now()
 WHERE cook_day_capacity.allocated <= EXCLUDED.max_meals
RETURNING *;                                      -- 0 rows → CAPACITY_BELOW_ALLOCATED
```
Under READ COMMITTED, a concurrent UPDATE waits on the row lock and re-evaluates `WHERE` against the committed row, so the last slot is granted exactly once. CHECK violation `23514` (defence in depth) maps to `CAPACITY_EXHAUSTED` / `CAPACITY_BELOW_ALLOCATED`.

## 5. API
No HTTP endpoint reserves or releases capacity; those are service-only.

| Method | Path | Role | Request | Response | Errors |
|--------|------|------|---------|----------|--------|
| GET | /cooks/me/capacity | cook | `?from&to` (≤ 62 days) | `{defaultMaxMeals, days:[{date, maxMeals, allocated, remaining, isOverride, blocked}]}` (virtual rows for unmaterialised dates) | VALIDATION_FAILED |
| PUT | /cooks/me/capacity/default | cook | `{defaultMaxMeals}` | `{defaultMaxMeals}` | CAPACITY_BELOW_ALLOCATED `{dates:[{date, allocated}]}` |
| PUT | /cooks/me/capacity/:date | cook | `{maxMeals}` | `CapacityDay` | DATE_IN_PAST, CAPACITY_BELOW_ALLOCATED `{allocated}` |
| DELETE | /cooks/me/capacity/:date | cook | — | `CapacityDay` (reverted to default) | CAPACITY_BELOW_ALLOCATED |
| GET | /admin/capacity | admin | `?date&from&to&cookId` | `{rows:[{cookId, displayName, date, maxMeals, allocated, utilisationPct, blocked}]}` | — |
| GET | /admin/capacity/integrity | admin | `?from&to` | `{ok: boolean, drift:[{cookId, date, allocated, heldSum}]}` | — |

## 6. Service interface
All functions accept optional trailing `tx?: Tx`; when given, they run inside a SAVEPOINT of the caller's transaction.
```ts
export type CapacityRefType = 'subscription_seat'|'trial'|'order';
export type ReleaseReason = 'skip'|'pause'|'cancel'|'reallocated'|'unfulfilled'|'expired'|'other';
export interface Reservation { id: string; cookId: string; date: string; qty: number;
  refType: CapacityRefType; refId: string; status: 'held'|'released' }
export interface DayHeadroom { date: string; maxMeals: number; allocated: number; remaining: number; blocked: boolean }

reserve(input: { cookId: string; date: string; qty: number; refType: CapacityRefType; refId: string }, tx?: Tx)
  : Promise<Reservation>
  // throws CAPACITY_EXHAUSTED | COOK_UNAVAILABLE | COOK_NOT_ACTIVE | CAPACITY_NOT_CONFIGURED | DATE_IN_PAST | RESERVATION_CONFLICT
reserveMany(input: { cookId: string; dates: string[]; qty: number; refType: CapacityRefType; refId: string;
  onBlocked?: 'fail'|'skip' }, tx?: Tx)
  : Promise<{ reserved: Reservation[]; skippedBlocked: string[] }>
  // all-or-nothing; on failure throws CAPACITY_EXHAUSTED with details.failures: [{date, code}] (every failing date)
release(input: { refType: CapacityRefType; refId: string; date: string; reason: ReleaseReason }, tx?: Tx)
  : Promise<{ released: boolean }>          // false = nothing held (idempotent)
releaseRange(input: { refType: CapacityRefType; refId: string; from: string; to?: string; reason: ReleaseReason }, tx?: Tx)
  : Promise<{ releasedDates: string[] }>
getReservations(ref: { refType: CapacityRefType; refId: string }, tx?: Tx): Promise<Reservation[]>
getHeadroom(cookIds: string[], dates: string[], tx?: Tx): Promise<Map<string, DayHeadroom[]>> // includes virtual rows
getUtilisation(filter: { from: string; to: string; cookIds?: string[] }, tx?: Tx)
  : Promise<Array<{ cookId: string; date: string; maxMeals: number; allocated: number }>>
verifyIntegrity(range: { from: string; to: string }, tx?: Tx)
  : Promise<Array<{ cookId: string; date: string; allocated: number; heldSum: number }>>   // empty = OK
// event handlers (registered in-tx; not for direct use by other modules)
onUnavailabilityDeclared(e: { cookId: string; unavailabilityId: string; startDate: string; endDate: string }, tx: Tx): Promise<void>
onUnavailabilityCancelled(e: { cookId: string; unavailabilityId: string; startDate: string; endDate: string }, tx: Tx): Promise<void>
onCookSuspended(e: { cookId: string }, tx: Tx): Promise<void>    // blocks dates ≥ today (materialised rows) + flag checked by reserve via assertCookActive
onCookReinstated(e: { cookId: string }, tx: Tx): Promise<void>
```
Block handlers materialise rows for the range (with default max) and set `blocked=true, block_source, block_ref`; unblock clears only rows whose `block_ref` matches.

```ts
reassign(i: { refType: CapacityRefType; refId: string; date: string; toCookId: string }, tx: Tx): Promise<Reservation>
  // one SAVEPOINT: release held ref (reason 'reallocated') + reserve same ref at toCookId; on error old hold intact. NOT_FOUND if not held.
```
Ref rule (docs/contracts.md): seat-day hold = `{refType:'subscription_seat'|'trial', refId: seatId, date, qty:1}`; the ref is kept for life (subscription → order owns it after `markOrdered`). Reallocation (fulfilment) = `reassign({…, toCookId: B})` — was reserve(order ref) + release(original).

## 7. Events / notifications / alerts emitted
| Event / alert | Trigger | Consumers |
|---------------|---------|-----------|
| `capacity.changed` | default/override changed | notifications (none in MVP), discovery cache (if any) |
| `capacity.full` | reserve makes `remaining = 0` for a date | ops dashboard counter |
| alert `capacity.integrity_drift` (critical) | `verifyIntegrity` non-empty (daily job, ADR-09) | ops |
| alert `capacity.high_utilisation` (low) | utilisation ≥ 90% for next working day at cutoff | ops |

## 8. Validations
- `qty` 1–20 integer; `maxMeals`/`defaultMaxMeals` 0–200 integer.
- Dates ISO `YYYY-MM-DD`, ≥ `clock.today()`; overrides ≤ 120 days ahead; `reserveMany.dates` 1–62 distinct dates, sorted server-side.
- `refId` uuid.

## 9. Error handling
| Code | HTTP (when surfaced by a caller's endpoint) |
|------|------|
| VALIDATION_FAILED, DATE_IN_PAST | 400 |
| FORBIDDEN | 403 |
| CAPACITY_EXHAUSTED (`details.failures`) | 409 |
| COOK_UNAVAILABLE | 409 |
| RESERVATION_CONFLICT | 409 |
| CAPACITY_BELOW_ALLOCATED (`details.allocated` or `details.dates`) | 409 |
| COOK_NOT_ACTIVE, CAPACITY_NOT_CONFIGURED | 422 |
| SERIALIZATION_RETRY_EXHAUSTED | 503 |

## 10. Permissions
| Endpoint / function | Rule |
|---------------------|------|
| /cooks/me/capacity* | role cook; cook resolved from `req.user.id` |
| /admin/capacity* | admin any scope; read-only |
| `reserve*`/`release*` | service-only; callers: subscriptions (incl. trial), orders (release), fulfilment (`reassign`). Ownership checks are the caller's job |

## 11. Edge cases
- Last slot raced by a new subscription and a reallocation: exactly one wins; loser gets CAPACITY_EXHAUSTED and (fulfilment) tries next candidate.
- `max_meals = 0` override: valid "day off without reason" only if `allocated = 0`; otherwise cook must declare unavailability.
- Default lowered from 20→15 with 18 allocated on some future date → rejected, dates listed.
- Release twice / release after reallocation → second returns `released:false`, no decrement.
- Reserve replay after client timeout → same reservation returned, `allocated` unchanged.
- Unavailability cancelled while a second unavailability blocks overlapping dates — impossible (cooks forbids overlap).
- Suspension + materialisation: unmaterialised dates are protected by `assertCookActive` pre-check; a reserve racing the suspension may succeed and is then handled by fulfilment via `cook.suspended` (accepted).
- PGlite is single-connection: true concurrency tests must also run on Postgres 16 (CI service container).

## 12. Acceptance criteria
- CAP-AC-1 Given max 10, allocated 9, when 50 concurrent `reserve(qty=1)` with distinct refs run, then exactly 1 succeeds, 49 get CAPACITY_EXHAUSTED, final `allocated = 10`.
- CAP-AC-2 Given allocated 0, max 5, when 20 concurrent reserves run, then exactly 5 succeed and `allocated = Σ held qty = 5`.
- CAP-AC-3 Given a direct SQL `UPDATE … SET allocated = max_meals + 1`, then the DB rejects with CHECK violation.
- CAP-AC-4 Given allocated 8, when the cook sets override 7, then 409 CAPACITY_BELOW_ALLOCATED and max unchanged.
- CAP-AC-5 Given a held reservation, when `reserve` is replayed with the same ref/date/qty, then the same id is returned and `allocated` unchanged.
- CAP-AC-6 Given `release` called twice for the same ref/date, then `allocated` decremented once.
- CAP-AC-7 Given `reserveMany` over 20 dates where 2 dates are full, then nothing is reserved and both dates are listed in `details.failures`.
- CAP-AC-8 Given an unavailability declared for date D, when `reserve` for D, then COOK_UNAVAILABLE; after cancellation, reserve succeeds.
- CAP-AC-9 Given a caller tx where `reserve` on cook B fails, then the caller can still `reserve` on cook C and commit.
- CAP-AC-10 Given the daily job, when any (cook,date) has `allocated ≠ Σ held qty`, then a critical alert is raised.
