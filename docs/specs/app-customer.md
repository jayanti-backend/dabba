# Customer App — Specification
Requirements covered: CUS-01..CUS-15, FUL-05 (customer side), FUL-06, NFR-03, NFR-07, NFR-09
Open questions touched: Q2, Q4, Q6, Q7, Q8, Q10, Q12, Q13, Q16, Q18, Q19
App: `apps/customer` (Vite + React, mobile-first PWA-capable, `standard` density — see `ui-system.md`).

## 1. Purpose
Let a customer find a nearby home cook, subscribe and pay in advance, and manage daily lunches (skip / pause / address change) with deadlines visible up front, while seeing exactly what they paid for and what they consumed (T5).

## 2. Functional requirements
| ID | Requirement | Req IDs |
|----|-------------|---------|
| CUSAPP-FR-1 | Phone OTP login; first login collects name + default address | NFR-03 |
| CUSAPP-FR-2 | Discovery list (no map) of cooks serving the selected address, sorted by server ranking, showing distance (km, 1 dp), rating, price from, diet tags, "X seats left this week" | CUS-01 |
| CUSAPP-FR-3 | Filters: Veg, Jain, exclude allergens (multi), max distance; filters persist in session | CUS-02 |
| CUSAPP-FR-4 | Cook profile: bio, kitchen photos, rating (count), weekly menu (Mon–Fri), plans, remaining capacity per day for next 14 days | CUS-01 |
| CUSAPP-FR-5 | Subscribe: choose plan, start date, seats, address; see quote (meals × price, locked price note) and pay via mock gateway | CUS-03, Q16, Q18 |
| CUSAPP-FR-6 | Free trial: shown only when server says eligible; one-tap book trial meal | CUS-12, Q7 |
| CUSAPP-FR-7 | Home: today's meal tracker per seat (status timeline, cook, ETA window, replacement notice) | CUS-04, FUL-05 |
| CUSAPP-FR-8 | Calendar of upcoming meals (next 30 days) per subscription/seat with skip, address override, pause; each action shows its server-computed deadline | CUS-05..08 |
| CUSAPP-FR-9 | Shared seats: owner invites by phone, sees invite status, removes seat; member sets own diet/allergens/default address and manages own days | CUS-09, CUS-10, Q13 |
| CUSAPP-FR-10 | Wallet: prepaid balance, credit balance, statement (payments, meal charges, skips (₹0), refunds, credits, compensation), CSV download, refund request | CUS-11, Q4 |
| CUSAPP-FR-11 | Complaints: report late / wrong / missing / allergen issue on a delivered or due meal; track status; compensation history | CUS-15, Q8 |
| CUSAPP-FR-12 | Rate a delivered meal (1–5 + optional comment) once per order | CUS-14 |
| CUSAPP-FR-13 | Referrals: my code, share, apply code at signup, reward history (shows ₹0 rewards honestly while Q6 open) | CUS-13, Q6 |
| CUSAPP-FR-14 | Replacement opt-out: when the order is REALLOCATING/reassigned, customer may choose "Skip instead (no charge)" | FUL-05, Q10 |
| CUSAPP-FR-15 | In-app inbox of notifications | FUL-05 |

## 3. Business rules (client side; source of truth is server)
| ID | Rule |
|----|------|
| CUSAPP-BR-1 | Client never computes cutoffs. Every calendar day carries `changeDeadlineAt` and `lateSkipDeadlineAt` from server (policy `cutoff.change_hours_before_delivery_day`, `cutoff.late_skip_until`, Q2). Buttons enabled only while `now < deadline` (server clock offset applied). |
| CUSAPP-BR-2 | Before 22:00-type change cutoff: skip, pause, address override all allowed. Between change cutoff and late-skip cutoff: only skip ("late skip"), copy says "You won't be charged" (T5). After late-skip: all locked, show "Locked — contact support". |
| CUSAPP-BR-3 | Show "Price locked at ₹X until <period end>" on subscription (Q16). |
| CUSAPP-BR-4 | Trial CTA hidden unless `GET growth/trial/eligibility` returns `eligible:true`; never infer locally (Q7, T13). |
| CUSAPP-BR-5 | Money rendered from paise; client sends no amounts to pay — server quote id only. |
| CUSAPP-BR-6 | Remaining capacity shown is indicative; subscribe may still fail with `CAPACITY_EXHAUSTED` (ADR-03). |
| CUSAPP-BR-7 | Compensation shown as credit (Q8); cash refunds only via refund request (Q4). |
| CUSAPP-BR-8 | Members cannot see payer's payment history or other seats' addresses. Owner sees all seats' days and diet/allergen tags, but not members' free-text notes (placeholder pending UQ-04). |
| CUSAPP-BR-9 | Working days / delivery window labels from `GET subscriptions/rules` (Q12). |

## 4. Client state & storage
| Data | Where | Lifetime | Notes |
|------|-------|----------|-------|
| Access JWT (15 min) | memory only | tab | never localStorage |
| Refresh token | httpOnly Secure SameSite=Strict cookie set by API | per server policy | UQ-05: confirm refresh mechanism |
| `serverClockOffsetMs` | memory | session | from `Date` response header; used for deadline countdowns |
| Selected address, filters | sessionStorage | session | |
| Server data cache (discovery, calendar, wallet) | query cache (in-memory, stale-while-revalidate 30 s; calendar/today 15 s) | tab | invalidated after mutations |
| Device fingerprint id | localStorage `dabba.device` (random UUID) | persistent | sent on OTP verify + trial (Q7) |
| Subscribe draft (plan, start, seats) | sessionStorage | until paid | survives gateway redirect |
| Pending payment id | sessionStorage | until terminal status | resume polling after reload |
| Idempotency keys for mutations | memory per attempt | until success | `Idempotency-Key` header on subscribe, pay, complaint, refund request |
No PII written to localStorage besides the device UUID. Logout clears memory, sessionStorage, query cache.

## 5. Screens & routes
All endpoints prefixed `/api/v1`. "→" = called on load; "⇢" = called on action.

| Route | Purpose | Data shown | Actions | Endpoints | Empty / Loading / Error |
|-------|---------|-----------|---------|-----------|-------------------------|
| `/login` | Phone entry | — | Send OTP | ⇢ `POST identity/otp/request` | Error: `OTP_RATE_LIMITED` → "Try again in N s" |
| `/login/verify` | OTP entry | masked phone, resend timer | Verify, resend | ⇢ `POST identity/otp/verify`, `POST identity/otp/request` | `OTP_INVALID` inline; 3rd failure → back to phone |
| `/onboarding` | Name, default address, referral code (optional) | — | Save | ⇢ `PATCH identity/me`, `POST identity/me/addresses`, `POST growth/referrals/apply` | Invalid code → inline, non-blocking |
| `/` (Home) | Today tracker | per seat: status timeline, cook, delivery window, deadline banner for tomorrow, replacement notice | Open calendar, report issue, rate, opt out of replacement | → `GET orders/mine/today`, `GET subscriptions/mine`; ⇢ `POST orders/:orderId/replacement-opt-out` | Empty (no sub): "Find a cook near you" CTA + trial CTA if eligible; Skeleton timeline; Error + Retry |
| `/discover` | Cook list | name, photo, distance, rating (n), price from, diet tags, seats left | Filter, open cook | → `GET discovery/cooks?addressId&diet&excludeAllergens&maxKm&page` | Empty: "No cooks deliver here yet" + change address; skeleton cards |
| `/cooks/:cookId` | Profile | bio, photos, rating, plans, weekly menu, capacity strip 14 days | Choose plan, start trial | → `GET discovery/cooks/:cookId`, `GET menus/cooks/:cookId/weeks/:weekStart`, `GET menus/cooks/:cookId/plans`, `GET capacity/cooks/:cookId/availability?from&to`, `GET growth/trial/eligibility` | Menu not published: "Menu coming soon"; full: "Fully booked till <date>" disables subscribe |
| `/subscribe/:cookId` | Configure | plan, start date (only days with capacity), seats count, address, quote | Get quote, pay | ⇢ `POST subscriptions/quote`, `POST subscriptions` (returns `subscriptionId`, `paymentId`) | `CAPACITY_EXHAUSTED` → refresh capacity + pick another date; `VALIDATION_FAILED` inline |
| `/pay/:paymentId` | Mock gateway | amount, payer | Pay success / fail (mock) | ⇢ `POST ledger/payments/mock/:paymentId/complete` (dev/mock only); → poll `GET ledger/payments/:paymentId` every 2 s up to 60 s | Pending spinner "Confirming payment…"; Failed → retry with new payment; Timeout → "We'll update you" + inbox |
| `/subscribe/done/:subscriptionId` | Confirmation | first delivery date, deadlines, price lock | Invite members, go home | → `GET subscriptions/:subscriptionId` | — |
| `/trial/:cookId` | Book trial | date options, address | Book | ⇢ `POST subscriptions/trial` | `TRIAL_INELIGIBLE` → neutral copy "Free trial isn't available for this account" (no reason leak) |
| `/calendar` | Upcoming meals (30 days) | per day per seat: status, menu item, address, `changeDeadlineAt`, `lateSkipDeadlineAt` | Skip, undo skip, change address, pause range, resume | → `GET subscriptions/:id/calendar?from&to`, `GET subscriptions/rules`; ⇢ `POST subscriptions/:id/skips`, `DELETE subscriptions/:id/skips/:date?seatId`, `PUT subscriptions/:id/address-overrides/:date`, `DELETE subscriptions/:id/address-overrides/:date?seatId`, `POST subscriptions/:id/pause`, `POST subscriptions/:id/resume` | `CUTOFF_PASSED` → refresh day, show locked state; holidays shown greyed "No delivery" |
| `/subscriptions/:id` | Subscription detail | plan, price lock, period, meals remaining, status, seats | Pause, resume, manage seats | → `GET subscriptions/:id` | — |
| `/subscriptions/:id/seats` | Shared seats (owner) | seats, invite status, each seat's diet tags | Invite by phone, cancel invite, remove seat | → `GET subscriptions/:id/seats`; ⇢ `POST subscriptions/:id/seats/invites`, `DELETE subscriptions/:id/seats/invites/:inviteId`, `DELETE subscriptions/:id/seats/:seatId` | Empty: "Share with flatmates or family"; seats full → disable invite |
| `/invites` | Invites received | inviter name, cook, plan | Accept, decline | → `GET subscriptions/invites/mine`; ⇢ `POST subscriptions/invites/:inviteId/accept`, `POST subscriptions/invites/:inviteId/decline` | Expired invite → message |
| `/seat/:seatId/preferences` | Seat prefs (member or owner for own seat) | diet (veg/Jain), allergens, default address, notes for cook (≤140 chars) | Save | ⇢ `PATCH subscriptions/:id/seats/:seatId` | Warning when allergen conflicts with cook's menu tags |
| `/wallet` | Balances + statement | prepaid, credit, entries (date, type, meal, amount), period filter | Download CSV, request refund | → `GET ledger/me/balance`, `GET ledger/me/statement?from&to&cursor`; ⇢ `GET ledger/me/statement?format=csv`, `POST ledger/me/refund-requests` | Empty: "No transactions yet" |
| `/payments` | Payment history | gateway payments + status | — | → `GET ledger/me/payments` | — |
| `/support` | Complaints list + compensation history | complaint, status, attribution outcome (customer-safe), credit amount | New complaint | → `GET support/complaints/mine`, `GET support/compensations/mine` | Empty: "No issues reported" |
| `/support/new?orderId` | Report issue | order summary | Choose type (late/wrong/missing/allergen), note, photo | ⇢ `POST support/complaints` | Allergen type → shows urgent helpline + escalation copy |
| `/support/:complaintId` | Complaint detail | timeline, resolution, credit | — | → `GET support/complaints/:complaintId` | — |
| `/rate/:orderId` | Rate meal | meal, cook | Stars + comment | → `GET support/ratings/pending`; ⇢ `POST support/ratings` | `ALREADY_RATED` → show existing |
| `/referrals` | My referrals | code, share link, referred list, rewards (₹) | Share (Web Share API / copy) | → `GET growth/referrals/me` | Rewards ₹0 while Q6 open: "Rewards coming soon" |
| `/inbox` | Notifications | list | Mark read | → `GET notifications/inbox`; ⇢ `POST notifications/inbox/:id/read` | — |
| `/profile` | Profile + addresses | name, phone, addresses | Edit, add address, logout | → `GET identity/me`, `GET identity/me/addresses`; ⇢ `PATCH identity/me`, `POST identity/me/addresses`, `PATCH identity/me/addresses/:addressId`, `POST identity/logout` | — |

Today tracker steps (from order status): Scheduled → Confirmed → Cooking (PREPARING) → Ready → On the way (PICKED_UP) → Delivered. Side states: Skipped, Finding another cook (REALLOCATING), Not delivered (UNFULFILLED — "You won't be charged"), Delivery failed (reason), Cancelled.

## 6. Service interface (client modules)
| Export (`apps/customer/src/…`) | Signature |
|--------------------------------|-----------|
| `api` (from `packages/api-client`) | typed functions per endpoint above |
| `useDeadline(deadlineAt)` | `{ isOpen: boolean; label: string; msLeft: number }` using server offset |
| `useTodayOrders()` | polls 30 s while any order not terminal |
| `formatINR(paise: number)` | from `packages/shared` |

## 7. Events / notifications consumed
Inbox items: payment confirmed/failed, subscription active, cook replaced (with new cook name), no replacement found (UNFULFILLED, not charged), delivery failed, complaint resolved + credit, invite received/accepted, price change for next period (Q16), referral reward.

## 8. Validations
| Field | Rule |
|-------|------|
| Phone | E.164 India `+91` + 10 digits starting 6–9 |
| OTP | 6 digits |
| Name | 2–60 chars |
| Address | line1 required, pincode 6 digits, geo point from pincode/autocomplete (UQ-06) |
| Pause range | from ≥ first changeable day; to ≥ from; ≤ policy max (server) |
| Seat note | ≤ 140 chars, plain text |
| Complaint note | ≤ 500 chars; photo ≤ 5 MB jpeg/png |
| Rating | integer 1–5; comment ≤ 300 |

## 9. Error handling (server code → UI)
| Code | HTTP | UI |
|------|------|----|
| `OTP_INVALID` / `OTP_RATE_LIMITED` | 400/429 | inline + countdown |
| `UNAUTHENTICATED` | 401 | silent refresh once, else → `/login` keeping return path |
| `FORBIDDEN` / `NOT_FOUND` | 403/404 | "This isn't available" page (no data leak) |
| `CUTOFF_PASSED` | 409 | refetch day; toast "Deadline passed at <time>" |
| `CAPACITY_EXHAUSTED` | 409 | refetch capacity; suggest next available date |
| `TRIAL_INELIGIBLE` | 403 | neutral copy |
| `PAYMENT_FAILED` | 402 | retry option |
| `SEATS_FULL` / `INVITE_EXPIRED` / `ALREADY_MEMBER` | 409 | inline |
| `ALREADY_RATED` / `COMPLAINT_EXISTS` | 409 | open existing |
| `VALIDATION_FAILED` | 400 | map `details` to fields |
| Network error | — | OfflineBanner; mutations not auto-retried except idempotent GETs |

## 10. Permissions (what the customer may see)
| Data | Owner | Member | Notes |
|------|-------|--------|-------|
| Subscription plan/status | ✓ | ✓ (own seat) | |
| Payments, wallet, refunds | ✓ | ✗ | payer only (Q13) |
| Other seats' addresses | ✓ | ✗ | |
| Other seats' allergens | tags only | ✗ | UQ-04 |
| Cook phone/address | ✗ | ✗ | kitchen area name + distance only |
| Rider identity | first name + masked call bridge (later) | same | NFR-03 |
| Attribution detail | outcome only ("Kitchen delay") | same | no internal timestamps of other parties |

## 11. Edge cases
- Deadline passes while dialog is open → server rejects `CUTOFF_PASSED`; UI refreshes and explains.
- Device clock wrong → countdown uses server offset; server is authority.
- Payment succeeds but app closed → on reopen, pending payment id in sessionStorage resumes polling; inbox confirms.
- Double tap "Pay" → same `Idempotency-Key`; single payment.
- Capacity sells out between profile view and subscribe → `CAPACITY_EXHAUSTED`.
- Cook becomes unavailable for a day already in calendar → day shows "Finding another cook" / new cook name / "Not delivered — no charge".
- Member removed while viewing → 403 → redirect home with message.
- Pause covering a holiday or skipped day → server merges; UI shows result days.
- Address override to an address the cook doesn't serve → server `ADDRESS_NOT_SERVICEABLE`; UI offers skip instead.
- Allergen chosen that the cook's menu contains → warning before save; server decides whether subscription remains valid (UQ-07).
- Cook price change mid-period → existing period unchanged; banner for next period.

## 12. Acceptance criteria
- CUSAPP-AC-1 Given a customer on `/calendar`, When a day's `changeDeadlineAt` is in the future, Then Skip, Change address and Pause are enabled and the deadline label reads "Change by <Day HH:mm>".
- CUSAPP-AC-2 Given now is between change cutoff and late-skip cutoff, When viewing that day, Then only "Skip (no charge)" is enabled.
- CUSAPP-AC-3 Given the server returns `CUTOFF_PASSED`, When the user confirms a skip, Then the day re-renders as locked and no optimistic state remains.
- CUSAPP-AC-4 Given filters Jain + exclude peanut, When results load, Then request carries `diet=jain&excludeAllergens=peanut` and every card shows Jain tag.
- CUSAPP-AC-5 Given trial eligibility false, When opening a cook profile, Then no trial CTA is rendered.
- CUSAPP-AC-6 Given the user double-taps Pay, Then exactly one `POST subscriptions` with one `Idempotency-Key` is sent.
- CUSAPP-AC-7 Given an order in REALLOCATING, When Home loads, Then tracker shows "Finding another cook" and an opt-out "Skip instead (no charge)".
- CUSAPP-AC-8 Given a member seat, When visiting `/wallet`, Then the app shows "Payments are managed by <owner first name>" and makes no ledger calls.
- CUSAPP-AC-9 Given statement entries, Then all amounts are rendered from paise with 2 decimals and skipped meals show ₹0.00.
- CUSAPP-AC-10 Given logout, Then memory, sessionStorage and query cache are cleared and back navigation shows `/login`.

## New open questions (not yet in open-questions.md)
- UQ-04 Shared seat privacy: may the owner see members' allergen details and notes, or only tags?
- UQ-05 Auth refresh: does the API issue a refresh token (httpOnly cookie) alongside the 15-min access JWT? (ADR-07 is silent. Matters most for an offline rider.)
- UQ-06 Address geocoding: pincode centroid, or a places autocomplete provider? Distance accuracy depends on it.
- UQ-07 If a member adds an allergen that the subscribed cook's menu contains, is the seat blocked, auto-switched, or warned only?
