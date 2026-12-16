# Admin App — Specification
Requirements covered: ADM-01..ADM-08, FUL-01, FUL-05, FUL-06, FIN-05..FIN-09, NFR-05, NFR-07
Open questions touched: Q1..Q21 (policy editor surfaces all policy keys with their Q-ID)
App: `apps/admin` (Vite + React, desktop-first ≥ 1024 px, `standard` + `compact` table density — `ui-system.md`). Users: Ops (Rahul's team, scope `ops`) and Finance (Shatakshi, scope `finance`).

## 1. Purpose
Give a 3-person ops team one screen that shows problems before customers call (T16) and lets them act (reallocate, reassign, compensate), and give finance a ledger-true view that tallies to the rupee at month end (T17).

## 2. Functional requirements
| ID | Requirement | Req IDs |
|----|-------------|---------|
| ADMAPP-FR-1 | OTP login (admin phones allow-listed); scope-aware navigation | NFR-03 |
| ADMAPP-FR-2 | Dashboard tiles for a business date: active subs, today's meals (by status), cook availability (available / unavailable), capacity utilisation %, prep / pickup / delivery progress, delays (late vs SLA), reallocation status (in progress / covered / unfulfilled), open complaints, missing containers, pending payouts, pending refunds | ADM-01 |
| ADMAPP-FR-3 | Live exception queue (alerts): severity, type, entity, age, owner; ack, assign to me, resolve with note; new items arrive without reload | ADM-05, ADM-06 |
| ADMAPP-FR-4 | Cooks: list (status, rating, reliability, utilisation, new-cook flag), detail (profile, verification checklist, menu, capacity calendar, unavailability, complaints, payouts), approve/reject verification, suspend, declare unavailability on cook's behalf, adjust capacity (audited) | ADM-02, COK-01, FUL-01, Q17 |
| ADMAPP-FR-5 | Customers: search by phone/name, detail (subscriptions, seats, calendar, payments, balance, complaints, compensation, trial/referral records), goodwill credit (finance scope) | ADM-03 |
| ADMAPP-FR-6 | Riders: list, create/edit, availability, today's progress per rider (last sync time, pending stops) | ADM-04 |
| ADMAPP-FR-7 | Route assignment: per date, generate routes, assign rider, reorder stops, move order between routes, publish; live progress | ADM-04 |
| ADMAPP-FR-8 | Reallocation: trigger for cook + date range (or from unavailability alert), see run status per affected order (searching / assigned to X / unfulfilled / customer opted out), candidates with score breakdown and hard-filter reasons, manual assign | FUL-02..06, FAIR-01 |
| ADMAPP-FR-9 | Complaints: queue, detail with evidence timeline (ready_at, picked_at, delivered_at vs slots), system attribution (kitchen / rider / platform / ambiguous), override with reason, compensation per policy (Q8, Q9) | CUS-15, FIN-06 |
| ADMAPP-FR-10 | Finance: ledger explorer (accounts, transactions, entries), reverse a transaction (reason), payouts (weekly run, statements, mark paid), refund requests approve/reject, reconciliation (daily/monthly: ledger sums to 0, gateway vs `gateway:clearing`, delivered meals vs charges, payouts vs `bank:payouts`), reports (daily, monthly; CSV export) | FIN-01..09 |
| ADMAPP-FR-11 | Policy editor: list policy keys with current value, version, effective date, **linked open-question ID with link to `open-questions.md` row**, history/diff; create new version (effective from, reason) | ADM-08 |
| ADMAPP-FR-12 | Audit log: filter by actor, entity, action, date; before/after JSON diff | ADM-07, NFR-05 |
| ADMAPP-FR-13 | Containers: missing list (> `container.missing_after_days`), by customer/kitchen/rider | RID-07, Q15 |
| ADMAPP-FR-14 | Jobs (dev/demo + emergency): run order generation, payout, daily report for a date | ADR-09 |

## 3. Business rules
| ID | Rule |
|----|------|
| ADMAPP-BR-1 | Every mutating action shows a confirm dialog naming the effect and requires a reason field when it touches money, capacity, policy, attribution or verification; reason sent to API and visible in audit. |
| ADMAPP-BR-2 | Scope gating: `finance` screens/actions hidden for ops-only users and vice versa; server enforces (403). Users with both scopes see both. |
| ADMAPP-BR-3 | Ledger UI is read-only except "Reverse" (FIN-09); no edit/delete affordance exists. |
| ADMAPP-BR-4 | Policy edit creates a new version; cannot edit past versions; effective_from ≥ now (server). Policy value editor typed by schema returned with the key (number/percent/paise/time/enum). Changing a key linked to an OPEN question shows banner "Business decision pending: Q7 — owner Aniruddha + Shatakshi". |
| ADMAPP-BR-5 | Manual reallocation candidate list shows hard-filter failures (allergen, Jain, area, capacity) as disabled rows with reason; cannot select a hard-filtered cook (FAIR, ADR-13). |
| ADMAPP-BR-6 | Amounts entered in rupees with 2 decimals, converted to paise; displayed via `formatINR`. |
| ADMAPP-BR-7 | Dashboard and queue refresh: queue via SSE with 15 s polling fallback; tiles poll 30 s; "Updated hh:mm:ss" always visible. |
| ADMAPP-BR-8 | Customer PII (phone) masked by default; "Reveal" is audited (`pii.reveal`). |

## 4. Client state & storage
| Data | Where | Lifetime |
|------|-------|----------|
| Access JWT | memory | tab; refresh via httpOnly cookie (UQ-05); idle 30 min → warning dialog 2 min → logout |
| Selected business date, filters, table sort | URL query params | shareable links |
| Query cache | memory (SWR) | tab |
| SSE connection for exceptions | one `EventSource` per tab; reconnect with `Last-Event-ID` | tab |
| Column preferences | localStorage `dabba.admin.cols` | persistent (no PII) |
No PII, ledger data or tokens in localStorage/sessionStorage.

## 5. Screens & routes
Endpoints prefixed `/api/v1`. Scope column: O = ops, F = finance.

| Route | Scope | Purpose / data | Actions | Endpoints | Empty / Loading / Error |
|-------|-------|----------------|---------|-----------|-------------------------|
| `/login` | — | OTP | Send, verify | ⇢ `POST identity/otp/request`, `POST identity/otp/verify` | non-admin role → "No access" |
| `/` Dashboard | O,F | ADM-01 tiles (each links to filtered list) + exception queue panel (right) | Change date, ack/resolve alert | → `GET ops/dashboard?date`, `GET ops/exceptions?status=open`, SSE `GET ops/exceptions/stream`; ⇢ `POST ops/exceptions/:alertId/ack`, `POST ops/exceptions/:alertId/assign`, `POST ops/exceptions/:alertId/resolve` | Queue empty: "No open exceptions"; tile error shows "—" + retry per tile (one failing tile doesn't blank page); SSE down → "Live updates paused, polling" |
| `/exceptions` | O | Full queue table: severity, type (cook_unavailable, no_replacement, prep_late, pickup_late, delivery_late, delivery_failed, allergen_complaint, container_missing, payout_failed, sync_conflict), entity link, age, assignee | Bulk ack, filter | same as above | — |
| `/cooks` | O | table | filter by status | → `GET ops/cooks?status&q&page` | — |
| `/cooks/:cookId` | O (payout tab F) | tabs: Profile, Verification, Menu, Capacity, Unavailability, Orders, Complaints, Payouts | Approve/reject, suspend/reinstate, declare unavailable, set capacity day | → `GET ops/cooks/:cookId`, `GET capacity/admin/cooks/:cookId?from&to`, `GET menus/cooks/:cookId/weeks/:weekStart`; ⇢ `POST ops/cooks/:cookId/verification`, `POST ops/cooks/:cookId/suspend`, `POST ops/cooks/:cookId/reinstate`, `POST ops/cooks/:cookId/unavailability`, `PUT capacity/admin/cooks/:cookId/days/:date` | `CAPACITY_BELOW_ALLOCATED` inline |
| `/customers` | O | search | — | → `GET ops/customers?q&page` | No match |
| `/customers/:customerId` | O (+F for credit) | subs, seats, calendar, payments, balances, complaints, trial/referral | Skip day on behalf (audited), cancel order, goodwill credit (F), reveal phone | → `GET ops/customers/:customerId`, `GET subscriptions/admin/:subscriptionId/calendar?from&to`, `GET ledger/admin/customers/:customerId/statement`; ⇢ `POST subscriptions/admin/:subscriptionId/skips`, `POST orders/admin/:orderId/cancel`, `POST ledger/admin/customers/:customerId/credits`, `POST ops/customers/:customerId/reveal-phone` | — |
| `/riders` | O | list + today progress, last sync | create, edit, deactivate | → `GET ops/riders`; ⇢ `POST ops/riders`, `PATCH ops/riders/:riderId` | — |
| `/routes?date` | O | routes per rider: stops, windows, progress, pending sync, unassigned orders | Generate, assign rider, reorder, move order, publish | → `GET delivery/admin/routes?date`; ⇢ `POST delivery/admin/routes/generate`, `PATCH delivery/admin/routes/:routeId`, `POST delivery/admin/routes/:routeId/orders/:orderId/move`, `POST delivery/admin/routes/:routeId/publish` | `ROUTE_VERSION_CONFLICT` (another admin edited) → reload diff |
| `/reallocations` | O | runs list: cook, dates, affected n, covered n, unfulfilled n, status | Trigger new | → `GET fulfilment/admin/reallocations?date`; ⇢ `POST fulfilment/admin/reallocations` | — |
| `/reallocations/:runId` | O | per order: customer seat (first name), diet/allergens, status, assigned cook, reason | View candidates, manual assign, mark unfulfilled + notify | → `GET fulfilment/admin/reallocations/:runId`, `GET fulfilment/admin/reallocations/:runId/orders/:orderId/candidates`; ⇢ `POST fulfilment/admin/reallocations/:runId/orders/:orderId/assign`, `POST fulfilment/admin/reallocations/:runId/orders/:orderId/unfulfilled` | `CAPACITY_EXHAUSTED` on assign → candidates refresh |
| `/complaints` | O | queue: type, age, attribution, SLA | filter | → `GET support/admin/complaints?status&type` | — |
| `/complaints/:complaintId` | O (+F view of ledger posts) | evidence timeline, attribution (system + override), policy compensation preview, ledger effects | Accept attribution, override (reason), resolve with compensation, escalate | → `GET support/admin/complaints/:complaintId`; ⇢ `POST support/admin/complaints/:complaintId/resolve` | Ambiguous → default platform-absorbs (Q9) pre-selected |
| `/containers` | O | missing list | mark found/lost | → `GET containers/admin/missing`; ⇢ `POST containers/admin/:movementId/resolve` | — |
| `/finance/ledger` | F | accounts + balances; transaction list; entry drill-down | Reverse (reason) | → `GET ledger/admin/accounts`, `GET ledger/admin/transactions?account&from&to&kind&cursor`, `GET ledger/admin/transactions/:txId`; ⇢ `POST ledger/admin/transactions/:txId/reverse` | `ALREADY_REVERSED` |
| `/finance/payouts` | F | weekly runs, per-cook statements, status | Run payout for week, mark paid (UTR ref), retry failed | → `GET ledger/admin/payouts?weekStart`, `GET ledger/admin/payouts/:payoutId`; ⇢ `POST ledger/admin/payouts/run`, `POST ledger/admin/payouts/:payoutId/mark-paid` | Run idempotent per week (`PAYOUT_RUN_EXISTS` → open it) |
| `/finance/refunds` | F | refund requests | Approve, reject (reason) | → `GET ledger/admin/refund-requests?status`; ⇢ `POST ledger/admin/refund-requests/:requestId/approve`, `POST …/reject` | — |
| `/finance/reconciliation` | F | checks with pass/fail + diff drill-down (daily / month) | Re-run | → `GET ledger/admin/reconciliation?period=day\|month&date` | Fail rows danger + link to offending txns |
| `/finance/reports` | F | daily + monthly report | Export CSV | → `GET ledger/admin/reports/daily?date`, `GET ledger/admin/reports/monthly?month`, `?format=csv` | — |
| `/policies` | O,F (per key `scope`) | key, value, version, effective_from, **Q-ID link**, status of Q (OPEN/ANSWERED) | View history, new version | → `GET ops/policies`, `GET ops/policies/:key/versions`; ⇢ `POST ops/policies/:key/versions` | Schema validation inline |
| `/audit` | O,F | table: time, actor, role, action, entity, diff | filter, open diff | → `GET ops/audit?actor&entity&entityId&action&from&to&cursor` | — |
| `/jobs` | O | jobs + last run | Run for date | → `GET ops/jobs`; ⇢ `POST ops/jobs/:jobName/run` | `JOB_ALREADY_RAN` → link to result |

## 6. Service interface (client modules)
| Export | Signature |
|--------|-----------|
| `useExceptionStream()` | `{ items, connected, lastEventAt }` SSE + polling fallback |
| `RequireScope({ scope, children })` | hides UI lacking scope |
| `ReasonDialog({ title, effect, onConfirm(reason) })` | BR-1 |
| `rupeesToPaise(str): number` | exact decimal parsing, rejects > 2 dp |

## 7. Events / alerts consumed
Exception queue types (FR-3) from `notifications`/`ops` alerts; dashboard tiles recomputed server-side. New critical (allergen complaint, no replacement, unfulfilled < 2 h before window) → toast + `aria-live="assertive"` + tab title badge.

## 8. Validations
| Field | Rule |
|-------|------|
| Reason (BR-1) | 5–500 chars |
| Money input | ≥ 0, ≤ 2 dp, ≤ policy cap for goodwill credit (UQ-12) |
| Policy value | per key schema (type, min/max); effective_from ≥ now |
| Capacity | integer ≥ allocated |
| UTR / payout ref | 6–30 alphanumeric |

## 9. Error handling
| Code | HTTP | UI |
|------|------|----|
| `FORBIDDEN_SCOPE` | 403 | "Needs finance access" page |
| `ROUTE_VERSION_CONFLICT`, `POLICY_VERSION_CONFLICT` | 409 | reload + show what changed |
| `CAPACITY_EXHAUSTED`, `CAPACITY_BELOW_ALLOCATED` | 409 | inline, refresh |
| `ALREADY_REVERSED`, `PAYOUT_RUN_EXISTS`, `JOB_ALREADY_RAN` | 409 | link to existing |
| `HARD_FILTER_VIOLATION` | 422 | candidate disabled with reason |
| 5xx / network | — | per-panel ErrorState + Retry; never blank whole dashboard |

## 10. Permissions
| Area | ops | finance |
|------|-----|---------|
| Dashboard, exceptions | ✓ | ✓ (read) |
| Cooks / customers / riders / routes / reallocation / complaints / containers | ✓ | read-only customer + complaint ledger effects |
| Goodwill credit, refunds, ledger, payouts, reconciliation, reports | ✗ | ✓ |
| Policies | keys with `scope=ops` | keys with `scope=finance` |
| Audit | ✓ | ✓ |
| Customer phone | masked; reveal audited | masked; reveal audited |

## 11. Edge cases
- Two admins resolve the same alert → second gets 409 → UI shows "Resolved by <name> at hh:mm".
- Reallocation triggered twice for same cook/date → server returns existing run; UI navigates to it.
- Candidate's capacity taken between view and assign → `CAPACITY_EXHAUSTED`; list refreshes.
- Policy change for today's cutoff while orders already generated → banner: "Applies from <effective_from>; today's orders unaffected".
- Reversing a payout transaction already marked paid → server rule; UI shows blocking reason.
- SSE disconnects behind proxy → polling fallback; badge "Live updates paused".
- Business date crossing midnight IST while dashboard open → date stays pinned to URL; banner "New day started — switch?".
- Rider with Conflict actions → exception `sync_conflict` links to rider + order.

## 12. Acceptance criteria
- ADMAPP-AC-1 Given an ops user, When the dashboard loads, Then all ADM-01 tiles render with values for the selected date and each tile links to its filtered list.
- ADMAPP-AC-2 Given a new alert is created server-side, Then it appears in the queue within 5 s (SSE) or 15 s (polling) without reload and is announced.
- ADMAPP-AC-3 Given an ops-only user, Then finance nav items are absent and direct navigation to `/finance/ledger` shows "Needs finance access" with no ledger API call.
- ADMAPP-AC-4 Given the policy list, Then each key shows its Q-ID linked to the open-questions row and an OPEN banner where applicable.
- ADMAPP-AC-5 Given a manual reallocation, Then hard-filtered cooks are visible but not selectable, with the failed filter named.
- ADMAPP-AC-6 Given any mutating money/policy/attribution action, Then a reason is required and appears in the audit log entry.
- ADMAPP-AC-7 Given the ledger explorer, Then no edit/delete controls exist; only Reverse.
- ADMAPP-AC-8 Given reconciliation fails, Then the failed check is shown with the diff amount and links to offending transactions.

## New open questions (not yet in open-questions.md)
- UQ-12 Goodwill credit: cap per customer or month, and does it need finance approval when ops raises it?
- UQ-13 Must admin logins be restricted beyond OTP (IP allow-list, 2nd factor)?
