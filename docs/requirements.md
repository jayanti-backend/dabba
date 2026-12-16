# Dabba — Requirements (Phase 1)

Source: `docs/discovery/transcript.txt` (discovery call, ~5 min, cut off early) + product brief.
Speakers: Aniruddha (founder/product), Rahul (operations), Mitul (delivery), Shatakshi (finance), Vandith (us).

## 1. Transcript facts (evidence)

| # | Fact | Who | Time |
|---|------|-----|------|
| T1 | Home cooks (aunties, retired people) sell to office workers/students | Aniruddha | 00:15 |
| T2 | Monthly subscription, paid in advance | Aniruddha | 00:44 |
| T3 | Skip day, pause for holidays, deliver to other office "as long as they tell us in time" | Aniruddha | 00:44 |
| T4 | Deadlines matter (cooks buy vegetables early) but must not be too strict (fever case) | Rahul/Aniruddha | 01:06 |
| T5 | "Customer should only pay for what they actually get" — core promise | Aniruddha | 01:19 |
| T6 | Allergies (peanut), Jain (no onion/garlic), flatmates/family share one subscription | Aniruddha | 01:29 |
| T7 | Cook publishes weekly menu + meal count; never push more than capacity (lost 2 cooks in pilot) | Rahul | 01:51 |
| T8 | Lunch guaranteed every working day (on the poster) | Aniruddha | 02:04 |
| T9 | Cooks drop out often (sick, gas cylinder, festival); manual calling today; system must handle | Rahul/Aniruddha | 02:14 |
| T10 | Cooks paid weekly; cooks set own prices | Aniruddha | 02:27 |
| T11 | Riders pick from multiple kitchens, drop before lunch; steel boxes being lost; reception-only offices; no network in IT-park basements; rider unsure if update recorded | Mitul | 02:44 |
| T12 | Revenue = commission per meal; free trial for new customers; referral reward undecided | Aniruddha | 03:21 |
| T13 | Pilot: one person did free trial four times | Shatakshi | 03:33 |
| T14 | Late/wrong/missing food: fair compensation; party at fault bears cost; rider vs kitchen blame | Aniruddha/Mitul | 03:36 |
| T15 | Ratings: good cooks get more orders, new cooks still get a chance | Aniruddha | 03:53 |
| T16 | Ops team of 3; want to know problems before customer calls; today WhatsApp groups | Rahul | 04:08 |
| T17 | Books must tally at month-end, every rupee: advances, refunds, payouts | Shatakshi | 04:17 |
| T18 | Launch scale disputed: "15 cooks, 2000 subscribers" vs "fifty" | Aniruddha/Rahul | 04:33 |
| T19 | Four apps: customer, cook, rider, ops | Aniruddha | 04:37 |

## 2. Roles

- **Customer** (subscriber; may be owner or member of a shared subscription).
- **Cook** (home kitchen owner).
- **Rider**.
- **Ops admin** (Rahul's team) and **Finance admin** (Shatakshi) — both `admin` role with permission scopes `ops`, `finance`.
- **System** (scheduled jobs: daily order generation, reallocation, SLA monitors, payouts).

## 3. Functional requirements

IDs are referenced by specs (`docs/specs`) and tests (`docs/tests`).

### Customer (CUS)
- CUS-01 Discover nearby cooks by location; see profile, rating, menu, price, plans, remaining capacity.
- CUS-02 Filter by dietary preference (veg, Jain, allergen-free).
- CUS-03 Subscribe to a cook's monthly plan with advance payment.
- CUS-04 View subscription: remaining meals, balance, upcoming meals, status.
- CUS-05 Pause / resume subscription.
- CUS-06 Skip a single meal.
- CUS-07 Override delivery address for a specific day.
- CUS-08 See change deadlines/rules before acting.
- CUS-09 Dietary preferences + allergies per person, communicated to cook.
- CUS-10 Shared subscription: owner invites members; member-level preferences, address, consumption.
- CUS-11 Payment history, meal-wise consumption, skips, refunds/credits, balance, statement.
- CUS-12 One free trial per eligible customer; abuse prevention (T13).
- CUS-13 Referral code; reward per configurable rules; reward history.
- CUS-14 Rate cook/meal.
- CUS-15 Report late/wrong/missing meal; complaint tracking; compensation history.

### Cook (COK)
- COK-01 Register, kitchen details, service area (pincodes/radius), verification by ops.
- COK-02 Weekly menu: items, description, price, dietary tags, allergens; publish.
- COK-03 Change own prices (effective for future billing periods per policy).
- COK-04 Declare capacity per date (default + overrides).
- COK-05 Never allocated beyond capacity, including under concurrency (T7).
- COK-06 Mark unavailable (date range, reason); advance notice.
- COK-07 Daily order list with per-meal dietary notes, delivery schedule, change visibility before prep.
- COK-08 Update preparation status (preparing, ready, handed over).
- COK-09 Earnings: meals completed, commission, adjustments, weekly payouts, statements.
- COK-10 Notifications for assigned orders and changes.

### Fulfilment (FUL)
- FUL-01 Detect cook unavailability (self-declared or ops-declared).
- FUL-02 Find affected orders.
- FUL-03 Find eligible replacement cooks: availability, capacity, distance, dietary/allergen compatibility, fair ranking.
- FUL-04 Allocate without exceeding capacity; atomic.
- FUL-05 Notify customer, original cook, replacement cook, ops.
- FUL-06 No suitable replacement: escalate to ops + notify customer; order stays UNFULFILLED (never silently fulfilled).
- FUL-07 Financial effects of reallocation recorded (customer billed original agreed price; replacement cook paid per policy).

### Rider (RID)
- RID-01 Register, profile, availability.
- RID-02 View assigned route: pickups (multiple kitchens) and drops, priorities, deadlines.
- RID-03 Confirm pickup per order; report missing/incorrect package.
- RID-04 Delivery instructions incl. reception-only drop.
- RID-05 Confirm delivery with proof (OTP / photo ref / recipient name); record failure with reason.
- RID-06 Offline: view cached assignments, queue actions locally, auto-sync, idempotent replay, conflict handling, visible pending/synced state.
- RID-07 Steel containers: dispatch, deliver, return, missing.

### Admin / Ops (ADM)
- ADM-01 Dashboard: active subs, today's meals, cook availability, capacity utilisation, prep/pickup/delivery progress, delays, reallocation status, complaints, missing containers, pending payouts/refunds.
- ADM-02 Cook management: approve/verify, ratings, performance, capacity, history.
- ADM-03 Customer management: subscriptions, payments, complaints, skips/pauses, compensation.
- ADM-04 Rider ops: manage riders, assign routes, monitor progress.
- ADM-05 Exception management: unavailability, affected subscribers, trigger reallocation, escalations, delays, wrong/missing meals.
- ADM-06 Proactive alerts (list in brief §6).
- ADM-07 Audit trail of operational actions.
- ADM-08 Policy configuration (cutoffs, commission, trial, referral, compensation) — versioned.

### Finance (FIN)
- FIN-01 Append-only double-entry ledger in integer paise.
- FIN-02 Advance payments credited to customer prepaid balance (liability), not revenue.
- FIN-03 Revenue recognised per delivered meal only (T5): customer balance → cook payable + platform commission.
- FIN-04 Skips/cancellations/undelivered: no charge; balance refundable or credit.
- FIN-05 Refunds, credits, compensation, referral rewards, trial costs as distinct ledger accounts.
- FIN-06 Responsibility attribution from timestamps/evidence; at-fault party bears cost per policy.
- FIN-07 Weekly cook payouts with statements.
- FIN-08 Daily + monthly reports; reconciliation that proves ledger balances and ties to payments/meals/payouts.
- FIN-09 Corrections only via reversal entries — never modify history.

### Fair allocation (FAIR)
- FAIR-01 Ranking blends rating (Bayesian-smoothed), fulfilment reliability, distance, capacity headroom, dietary match.
- FAIR-02 New-cook exploration boost so new cooks are not starved.

## 4. Non-functional requirements

- NFR-01 Capacity integrity under concurrency (DB-level guarantee).
- NFR-02 Financial integrity: integer paise, balanced entries, immutable ledger, idempotent payments.
- NFR-03 Security: OTP auth, JWT, RBAC per role, resource ownership checks, input validation, rate limiting, no PII leakage across roles (cook sees name + dietary notes only, rider sees drop address only for assigned orders).
- NFR-04 Rider offline tolerance; idempotent sync via client-generated action IDs.
- NFR-05 Auditability: every ops/finance action audited with actor, before/after.
- NFR-06 Scale: design for 2,000 subscribers / 100+ cooks / ~50 riders per city; launch could be 50 (Q1).
- NFR-07 Accessibility WCAG 2.1 AA; mobile-first for customer/cook/rider; desktop-first admin.
- NFR-08 Low-literacy friendly cook UI (large targets, icons, Hindi-ready copy structure).
- NFR-09 Timezone: all business dates in Asia/Kolkata.
- NFR-10 Testability: modules independently testable with in-memory Postgres.

## 5. Key workflows

1. Subscribe → pay advance → daily orders generated (D-1 at cutoff) → cook prepares → rider picks → delivers → meal charged.
2. Skip/pause/address change before cutoff → order not generated / modified; after cutoff → policy (Q2).
3. Cook unavailable → affected orders → replacement search → allocate or escalate → notify → track.
4. Rider offline → queued actions → sync → idempotent apply / conflict surfaced.
5. Complaint → attribution from evidence → compensation per policy → ledger entries against at-fault party.
6. Weekly payout run → cook statements; month-end reconciliation report.

## 6. Risks and edge cases

- Overbooking race between new subscription and reallocation hitting same cook/date.
- Cook goes unavailable after orders generated / after prep started / mid-day.
- Allergen mismatch in replacement — must hard-filter, not rank.
- Shared subscription: member leaves; owner pays; member-level consumption.
- Price change mid-subscription (default: locked per billing period — Q).
- Rider double-taps offline, sync replays twice; two devices same rider; ops cancels order while rider offline.
- Delivery confirmed offline for an order that ops reassigned → conflict surfaced, not silently overwritten.
- Free trial abuse via new accounts: phone + device fingerprint + address + payment instrument hash.
- Working-day definition: weekends/holidays calendar (Q9).
- Partial month subscriptions, refunds on cancellation.
- Container never returned; customer churns holding containers.

## 7. Decisions taken under ambiguity

All ambiguous business rules live in a versioned **policy** table with conservative placeholder defaults, each tagged with its open question ID. See `open-questions.md`. No rule is hard-coded.
