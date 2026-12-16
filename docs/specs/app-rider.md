# Rider App — Specification
Requirements covered: RID-01..RID-07, NFR-03, NFR-04, NFR-07, FIN-06 (timestamps as evidence)
Open questions touched: Q9, Q12, Q14, Q15, Q19
App: `apps/rider` (installable PWA, service worker + IndexedDB, `simple` density — `ui-system.md`). Offline design per ADR-08.

## 1. Purpose
Let a rider run a multi-kitchen pickup → office drop route before lunch, including in basements with no network, with a guarantee that every tap is kept, sent exactly once, and its sync state is always visible.

## 2. Functional requirements
| ID | Requirement | Req IDs |
|----|-------------|---------|
| RIDAPP-FR-1 | OTP login; profile; availability toggle for tomorrow / today | RID-01 |
| RIDAPP-FR-2 | Route for today: pickups grouped by kitchen (sequence, pickup window, order count, containers) then drops (sequence, delivery window, address, instructions) | RID-02 |
| RIDAPP-FR-3 | Route and all data needed to finish it cached in IndexedDB; app shell cached by service worker; app opens and works fully offline | RID-06 |
| RIDAPP-FR-4 | Pickup checklist per kitchen: tick each order (by seat label + diet tag), container count out, "Picked up" confirm; report issue per order (Not ready, Missing, Wrong item, Damaged) | RID-03, RID-07 |
| RIDAPP-FR-5 | Drop list: per drop address, delivery window, reception-only flag + instruction text, recipient first name, proof type required | RID-04, Q19 |
| RIDAPP-FR-6 | Proof capture: `customer_otp` → 4-digit OTP entry; `reception_handover` → recipient name (required) + optional photo | RID-05, Q19 |
| RIDAPP-FR-7 | Failed delivery with reason (Customer not reachable, Reception refused, Address not found, Office closed, Customer refused, Damaged, Other + note) and optional photo | RID-05 |
| RIDAPP-FR-8 | Containers: count delivered + empty collected at each drop; returned to kitchen at pickup; day summary (out / delivered / collected / returned / missing) | RID-07, Q15 |
| RIDAPP-FR-9 | Outbox: every action written to IndexedDB **before** UI shows it done; per-action badge Pending / Synced / Conflict / Failed | RID-06, NFR-04 |
| RIDAPP-FR-10 | Global sync bar: "3 actions waiting — will send when online" / "Sending 3…" / "All synced · 11:42" / "1 needs attention" | RID-06 |
| RIDAPP-FR-11 | Auto-sync on reconnect (`online` event, Background Sync where supported, app foreground, 30 s interval while pending) + manual "Send now" / per-item "Retry" | RID-06 |
| RIDAPP-FR-12 | Conflict view: server reason in plain words, server's current state, "OK" acknowledge; conflicted actions never silently dropped | RID-06 |
| RIDAPP-FR-13 | Route refresh (pull/auto when online) merges server route with pending local actions | RID-02, RID-06 |

## 3. Business rules
| ID | Rule |
|----|------|
| RIDAPP-BR-1 | Each action = `{ actionId: uuidv4 (client), type, orderId?, kitchenId?, occurredAt (device time ISO), deviceTimeOffsetMs, baseVersion (order version from cache), payload }`. `actionId` generated once and reused on every retry (idempotency, ADR-08). |
| RIDAPP-BR-2 | Write-ahead: action persisted to IndexedDB outbox in one transaction with the local optimistic state change; only then UI updates. If the IDB write fails, show error, do not show success. |
| RIDAPP-BR-3 | Outbox sent FIFO by `createdAt`, batches ≤ 50, one sync in flight per device (Web Locks API `dabba-sync`; fallback BroadcastChannel leader). |
| RIDAPP-BR-4 | Result mapping: `applied` or `duplicate` → Synced; `conflict` → Conflict; `rejected` (4xx business, e.g. `OTP_MISMATCH`, `INVALID_TRANSITION`) → Failed; network / 5xx / 429 → stays Pending, backoff 2,4,8…60 s. 401 → refresh token then retry; never moves to Failed. |
| RIDAPP-BR-5 | Actions are never deleted from the outbox by the client except: Synced older than 24 h and route day closed; Conflict/Failed only after rider acknowledges **and** status reported synced to server (ack is itself not required server-side). |
| RIDAPP-BR-6 | OTP cannot be verified offline (no OTP or hash cached — brute-force risk). Offline OTP delivery shows Pending "OTP will be checked when online"; mismatch at sync → Failed with "OTP didn't match — call customer or mark failed" (UQ-10). |
| RIDAPP-BR-7 | Photos stored as Blob in IDB `photos` with client `photoId`; uploaded via idempotent `PUT …/proof-photos/:photoId` before the action that references it. |
| RIDAPP-BR-8 | Local state = server route snapshot + overlay of non-Synced actions in order. Route refresh never discards overlay. |
| RIDAPP-BR-9 | Timestamps: server records both `occurredAt` (device, corrected by offset) and `receivedAt`; attribution (Q9) uses `occurredAt` — so device clock offset is captured at each successful request from `Date` header. |
| RIDAPP-BR-10 | Outbox bound to `riderId`; if a different rider logs in on the device, foreign outbox is not sent and is shown as "Saved actions from <name> — log in as them to send". |
| RIDAPP-BR-11 | Proof type comes from drop data (`proofType`), never chosen freely by rider (Q19). |

## 4. Client state & storage
| Store (IndexedDB `dabba-rider` v1) | Key | Content | Lifetime |
|-----------------------------------|-----|---------|----------|
| `route` | `date` | `{ routeId, version, fetchedAt, pickups[], drops[] }` snapshot | until day closed + 1 day |
| `outbox` | `actionId` | action + `{ status: pending\|synced\|conflict\|failed, attempts, lastError, lastAttemptAt, serverResult, riderId, createdAt }`; index on `status`, `createdAt` | BR-5 |
| `photos` | `photoId` | Blob (jpeg ≤ 400 KB, client-compressed) + `uploaded` flag | until action Synced |
| `meta` | key | `deviceId`, `riderId`, `clockOffsetMs`, `lastSyncAt`, `schemaVersion` | persistent |
| Service worker cache | URL | app shell, icons, fonts, i18n | per release (versioned) |
| Access JWT | memory | — | refresh via httpOnly cookie (UQ-05); offline expiry does not block local work |
Startup: `navigator.storage.persist()` requested; on denial show one-time tip. IDB schema migrations keep existing outbox rows. No customer data beyond the day's assigned drops is cached (NFR-03).

## 5. Screens & routes
Endpoints prefixed `/api/v1`. All mutating actions go through `POST delivery/rider/sync` (never direct per-action endpoints) so online and offline paths are identical.

| Route | Purpose | Data shown | Actions | Endpoints | Empty / Loading / Error / Offline |
|-------|---------|-----------|---------|-----------|----------------------------------|
| `/login`, `/login/verify` | OTP | — | Send, Verify | ⇢ `POST identity/otp/request`, `POST identity/otp/verify` | Offline: "Need internet to log in" |
| `/` (Route) | Today overview | SyncBar, progress (pickups n/m, drops n/m), next stop card, list of kitchens then drops with badges | Open stop, refresh, Send now | → `GET delivery/rider/route?date=today` (if online; else IDB) | No route: "No route assigned yet" + refresh; Loading only when no cache; Offline: cached route + "Saved route from 09:12" |
| `/pickup/:kitchenId` | Pickup checklist | kitchen name, area, pickup window, orders (seat label, diet tag), containers expected | Tick orders, container stepper, "Picked up", report issue per order, return empty containers count | ⇢ queue `PICKUP_CONFIRMED`, `PICKUP_ISSUE`, `CONTAINERS_RETURNED` | "Picked up" disabled until every order ticked or issue reported |
| `/drop/:orderId` | Drop detail | address text, delivery window, reception-only banner + instruction, recipient first name, proof type, containers to collect, badge | Delivered (→ proof), Can't deliver | — | Reception-only banner uses warning style + icon |
| `/drop/:orderId/proof` | Proof | OTP field or recipient name + camera | Submit | ⇢ queue `DELIVERED`; photo → `PUT delivery/rider/proof-photos/:photoId` at sync | Offline OTP note (BR-6) |
| `/drop/:orderId/failed` | Failure | reason icons, note, optional photo | Submit | ⇢ queue `DELIVERY_FAILED` | Other requires note |
| `/sync` | Outbox detail | all actions grouped by status with time, stop, error/conflict reason | Send now, Retry (Failed), Acknowledge (Conflict/Failed) | ⇢ `POST delivery/rider/sync` | Empty: "Nothing waiting" |
| `/containers` | Day container summary | out / delivered / collected / returned / missing per kitchen | — | derived locally; → `GET containers/rider/summary?date` when online | — |
| `/profile` | Profile + availability | name, phone, vehicle | Toggle availability, logout | → `GET delivery/rider/me`; ⇢ `PATCH delivery/rider/me/availability`, `POST identity/logout` | Logout with pending actions → blocking dialog "3 actions not sent. Log out anyway? They stay saved on this phone." |

### 5.1 Sync API contract (expected; reconcile with `delivery` spec)
`POST /api/v1/delivery/rider/sync` — body `{ deviceId, actions: Action[] }` (≤ 50) → `200 { results: [{ actionId, status: 'applied'|'duplicate'|'conflict'|'rejected', code?, message?, order?: { orderId, status, version } }], routeVersion, serverTime }`.
Action types: `PICKUP_CONFIRMED {kitchenId, orderIds[], containersOut}`, `PICKUP_ISSUE {orderId, reason, note?}`, `CONTAINERS_RETURNED {kitchenId, count}`, `DELIVERED {orderId, proof: {type:'customer_otp', otp} | {type:'reception_handover', recipientName, photoId?}, containersDelivered, containersCollected}`, `DELIVERY_FAILED {orderId, reason, note?, photoId?}`.
If `routeVersion` > cached version → background `GET delivery/rider/route`.

### 5.2 Badge & sync bar states
| Badge | Icon | Meaning | Rider action |
|-------|------|---------|-------------|
| Pending | clock | saved on phone, not yet confirmed by server | none (auto) / Send now |
| Synced | check | server confirmed (applied or duplicate) | none |
| Conflict | split-arrows | server state differs (reassigned/cancelled/already delivered by other device) | read + OK |
| Failed | exclamation | server rejected (e.g. OTP mismatch) | Fix (new action) / Retry / OK |

| Sync bar text (ICU plural) | When | aria |
|---------------------------|------|------|
| "{n} actions waiting — will send when online" | offline, n>0 | polite |
| "Sending {n}…" | in flight | polite |
| "All synced · {hh:mm}" | n=0 | polite |
| "{n} need attention" (tap → `/sync`) | any Conflict/Failed unacknowledged | assertive once per new item |
| "Retrying in {s}s · Send now" | backoff | polite |

## 6. Service interface (client modules)
| Export | Signature |
|--------|-----------|
| `outbox.enqueue(type, payload, ctx)` | `Promise<OutboxItem>` — atomic IDB write + overlay update; throws `StorageError` |
| `outbox.list(filter?)` / `outbox.counts()` | `{ pending, synced, conflict, failed }` |
| `sync.run({ reason: 'online'\|'interval'\|'manual'\|'foreground'\|'bg-sync' })` | `Promise<SyncReport>`; no-op if lock held |
| `sync.retry(actionId)` | resets Failed → Pending (same actionId) |
| `route.load(date)` / `route.refresh()` | IDB first, network second; returns merged view |
| `useSyncStatus()` | React hook for bar + badges |

## 7. Events / notifications consumed
Route assigned / changed (inbox + route refresh), order cancelled by ops, drop reassigned, pickup window changed. Delivered via `GET notifications/inbox` when online; route version bump triggers refresh.

## 8. Validations
| Field | Rule |
|-------|------|
| OTP | exactly 4 digits (UQ-10: 4 vs 6) |
| Recipient name | 2–40 chars, letters/spaces |
| Container counts | integers 0–20; collected ≤ outstanding for that customer + 5 (soft warning) |
| Failure "Other" note | 5–200 chars |
| Photo | camera only (`capture="environment"`), compressed ≤ 400 KB |

## 9. Error handling
| Situation | Handling |
|-----------|----------|
| Network fail / timeout (10 s) | stay Pending, backoff, bar shows waiting |
| 401 | refresh token; if refresh fails, show login sheet over current screen; outbox untouched |
| 413/400 batch invalid | split batch, retry singly; offending item → Failed with code |
| `OTP_MISMATCH` | Failed; drop shows "OTP didn't match" with Re-enter OTP / Can't deliver |
| `ORDER_REASSIGNED`, `ORDER_CANCELLED`, `ALREADY_DELIVERED` | Conflict with server message + state |
| `INVALID_TRANSITION` | Failed; route refresh |
| IDB quota / write error | blocking error "Phone storage full — free space"; action not shown as done |

## 10. Permissions (what the rider may see)
| Data | Visible |
|------|---------|
| Drop address, instructions, recipient first name | only for orders on own route for today |
| Customer phone | ✗ (UQ-11: masked call bridge later) |
| Diet tag | ✓ (to hand right box) — allergen detail ✗ |
| Kitchen name + pickup address | own route only |
| Other riders' routes, payments, ratings | ✗ |
Cached data purged at day close + 1 day and on logout (after pending warning).

## 11. Edge cases
- Double tap "Delivered" offline → second tap ignored (button disabled after enqueue; same actionId if re-submitted).
- Replay: sync request succeeds server-side but response lost → retried batch returns `duplicate` → Synced.
- App killed / reloaded / phone restarted mid-route → outbox + route restored from IDB; Pending items resume.
- Two devices same rider → server dedupes by actionId; later conflicting DELIVERED → Conflict `ALREADY_DELIVERED`.
- Ops cancels/reassigns order while rider offline and rider marks delivered → Conflict, shown, not overwritten (requirements §6).
- Route changed while offline → on reconnect, outbox sent **before** route refresh so server judges against rider's base version.
- Device clock wrong → `deviceTimeOffsetMs` from last server contact sent with each action.
- Partial batch: some applied, some conflict → per-item badges.
- Token expired during 2-hour offline stretch → local work continues; login prompt only when sending.
- Service worker update during route → new SW waits (`skipWaiting` only when outbox empty or on next launch).
- Storage eviction → `persist()` requested; if route cache missing offline, show "Route not saved on this phone — find network" (outbox still intact in separate store).

## 12. Acceptance criteria
- RIDAPP-AC-1 Given the device is offline, When the rider marks 3 drops delivered, Then 3 outbox rows exist in IDB with status pending, each card shows Pending, and the bar reads "3 actions waiting — will send when online".
- RIDAPP-AC-2 Given 3 pending actions, When the page is reloaded (or the app killed) offline, Then all 3 remain Pending with identical actionIds.
- RIDAPP-AC-3 Given pending actions, When `online` fires, Then sync runs without user input and badges become Synced on `applied`/`duplicate`.
- RIDAPP-AC-4 Given a sync whose response is lost, When retried, Then the same actionIds are sent and the server's `duplicate` maps to Synced (no double delivery).
- RIDAPP-AC-5 Given ops cancelled an order, When the rider's offline DELIVERED syncs, Then badge = Conflict with the server reason and the action remains listed until acknowledged.
- RIDAPP-AC-6 Given an offline OTP that is wrong, When synced, Then badge = Failed with "OTP didn't match" and Re-enter / Can't deliver options.
- RIDAPP-AC-7 Given a reception-only drop, Then proof screen requires recipient name and shows reception instructions; OTP field is not shown.
- RIDAPP-AC-8 Given the IDB write fails, When the rider taps Delivered, Then UI does not show Delivered and an error is shown.
- RIDAPP-AC-9 Given a pickup checklist with an unticked order without issue, Then "Picked up" is disabled.
- RIDAPP-AC-10 Given sync bar state changes, Then a screen reader announces it (polite), and new conflicts/failures are announced assertively once.

## New open questions (not yet in open-questions.md)
- UQ-10 Delivery OTP: 4 or 6 digits? Can an OTP entered offline (checked only at sync) count as proof, or must the rider wait for network?
- UQ-11 Do riders need to call customers (a masked call bridge), e.g. for reception-only drops?
