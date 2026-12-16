# Rider App — Test Cases
Spec: `docs/specs/app-rider.md`. Tooling: vitest + `fake-indexeddb` for outbox/sync units; Testing Library + MSW; Playwright e2e with `context.setOffline(true)`, page reload, and service worker enabled (Chromium, mobile viewport). **All offline tests are P0.**

| ID | Type | Requirement/AC | Scenario | Preconditions | Steps | Expected |
|----|------|----------------|----------|---------------|-------|----------|
| RIDAPP-T-01 | e2e | FR-1 | OTP login + route loads | rider with route | login | Route screen lists kitchens then drops in sequence |
| RIDAPP-T-02 **P0** | e2e | FR-3 | App opens offline from cold start | route fetched once, SW installed | go offline, close tab, reopen URL | app shell + cached route render; "Saved route from hh:mm" |
| RIDAPP-T-03 **P0** | e2e | AC-1, FR-9/10 | Offline actions queue with badges + bar | offline | mark 3 drops delivered (reception proof) | 3 IDB outbox rows `pending`; each card Pending; bar "3 actions waiting — will send when online" |
| RIDAPP-T-04 **P0** | e2e | AC-2 | Never lose actions on reload | T-03 state | reload page offline; then kill + reopen browser context with same storage | 3 Pending, same actionIds, same payloads |
| RIDAPP-T-05 **P0** | e2e | AC-3, FR-11 | Auto-sync on reconnect | T-03 state | set online | one `POST delivery/rider/sync` with 3 actions, no tap needed; all Synced; bar "All synced · hh:mm" |
| RIDAPP-T-06 **P0** | integration | AC-4, BR-1 | Lost response → idempotent replay | MSW: first sync applies server-side but connection drops | trigger sync twice | second request carries identical actionIds; server returns `duplicate`; badges Synced; server has 1 delivery |
| RIDAPP-T-07 **P0** | unit | BR-2, AC-8 | Write-ahead: IDB failure | IDB `put` throws QuotaExceeded | tap Delivered | UI not updated to Delivered; error "Phone storage full"; no network request |
| RIDAPP-T-08 **P0** | integration | AC-5, FR-12 | Conflict: ops cancelled while offline | server returns `conflict` `ORDER_CANCELLED` | sync | badge Conflict; message shown; item kept in `/sync` until OK; OK keeps history row |
| RIDAPP-T-09 **P0** | integration | BR-4 | Partial batch results | 3 actions: applied, conflict, rejected | sync | badges Synced / Conflict / Failed respectively; bar "2 need attention" |
| RIDAPP-T-10 **P0** | integration | AC-6, BR-6 | Wrong OTP entered offline | offline DELIVERED with OTP 1111; server `rejected OTP_MISMATCH` | reconnect | Failed + "OTP didn't match"; Re-enter creates **new** actionId; Can't deliver available |
| RIDAPP-T-11 **P0** | unit | BR-6 | No OTP data cached | route payload | inspect IDB route store | no `otp`/`otpHash` fields present |
| RIDAPP-T-12 **P0** | integration | BR-4 | Server 5xx / timeout keeps Pending with backoff | MSW 503 | sync | remain Pending; attempts++; next try at 2,4,8 s (fake timers); never Failed |
| RIDAPP-T-13 **P0** | integration | FR-11 | Manual Send now + Retry Failed | Failed item (rejected once, then server fixed) | tap Retry | same actionId resent; Synced |
| RIDAPP-T-14 **P0** | integration | BR-4 | 401 during sync | access token expired | reconnect | refresh then sync; items never marked Failed; if refresh fails, login sheet shown and outbox intact |
| RIDAPP-T-15 **P0** | unit | BR-3 | Single sync in flight (two tabs) | 2 tabs open, pending items | fire `online` in both | exactly one sync request per batch (Web Locks) |
| RIDAPP-T-16 **P0** | unit | BR-3 | FIFO + batch size | 120 pending | sync | 3 requests of 50/50/20, ordered by createdAt |
| RIDAPP-T-17 **P0** | e2e | FR-13, BR-8 | Route refresh doesn't discard overlay | pending DELIVERED for order A; server route v2 still shows A as PICKED_UP | refresh route before sync | A still displays Delivered (Pending); after sync, Synced |
| RIDAPP-T-18 **P0** | edge | Edge | Outbox sent before route refresh on reconnect | route changed server-side while offline | reconnect | request order: `POST sync` then `GET route` |
| RIDAPP-T-19 **P0** | edge | Edge | Order removed from route with pending action | server route v2 drops order B; B has pending action | refresh | B listed under "Not in your route anymore" with its badge until synced/conflict |
| RIDAPP-T-20 **P0** | integration | BR-7 | Offline photo proof | offline reception proof with photo | reconnect | `PUT proof-photos/:photoId` precedes sync; action references photoId; retry of upload is idempotent |
| RIDAPP-T-21 **P0** | edge | Edge | Double tap Delivered offline | — | tap twice fast | exactly 1 outbox row |
| RIDAPP-T-22 **P0** | security | BR-10 | Different rider logs in on same device | rider A has 2 pending | logout (confirm dialog) → login as B | A's items not sent; notice shown; B's sync excludes them |
| RIDAPP-T-23 **P0** | edge | BR-9 | Device clock skew | device clock −20 min; offset captured | queue action | `occurredAt` + `deviceTimeOffsetMs` sent; server-corrected time within tolerance |
| RIDAPP-T-24 **P0** | edge | Edge | SW update with pending outbox | new SW available | deploy new version while 2 pending | new SW waits; outbox untouched; activates when empty/next launch |
| RIDAPP-T-25 **P0** | edge | Edge | IDB schema upgrade keeps outbox | v1 DB with pending rows | load app build with v2 schema | rows migrated, still Pending |
| RIDAPP-T-26 | integration | FR-4, AC-9 | Pickup checklist gating | kitchen with 4 orders | tick 3 | Picked up disabled; report issue on 4th enables it; actions queued |
| RIDAPP-T-27 | integration | FR-4 | Pickup issue reasons | — | report "Not ready" | `PICKUP_ISSUE` queued with reason; card shows Pending |
| RIDAPP-T-28 | integration | AC-7, FR-5/6 | Reception-only drop | drop `proofType=reception_handover` | open drop → Delivered | reception banner + instructions; recipient name required; no OTP field |
| RIDAPP-T-29 | negative | FR-6 | Proof validation | `customer_otp` drop | enter 3 digits | submit disabled; error text linked |
| RIDAPP-T-30 | integration | FR-7 | Failed delivery "Other" requires note | — | choose Other, empty note | blocked; with note → `DELIVERY_FAILED` queued |
| RIDAPP-T-31 | integration | FR-8 | Container counts summary | out 10, delivered 8, collected 6, returned 4 | open `/containers` | per-kitchen numbers derived from actions; missing count highlighted |
| RIDAPP-T-32 | security | Perm | No customer phone / other routes | route payload | inspect DOM + IDB | no phone fields; only today's assigned drops cached |
| RIDAPP-T-33 **P0** | e2e | AC-10, A11Y-04 | Sync bar announcements | screen-reader live region | go offline, queue, reconnect, inject conflict | `role=status` text updates; conflict announced assertive once |
| RIDAPP-T-34 | edge | Edge | Logout with pending actions | 2 pending | logout | blocking dialog with count; cancel keeps session |
| RIDAPP-T-35 **P0** | e2e | NFR-04 | Basement scenario end-to-end | full route | offline from first drop to last (8 drops, 1 failure), reload twice, reconnect | 9 actions synced exactly once; server order states match; no Pending left |
