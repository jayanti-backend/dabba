# Agent: Security review of design

Source: `agent-af69b3e974f8b88a9.jsonl`

## User · 2026-12-16 17:56:34

Independent Security Reviewer for "Dabba" (home-cooked meal subscription platform: customer, cook, rider, admin apps + Fastify API, Postgres). Root: "/Users/coditas/Documents/AI Engineer/session 4 " (trailing space — quote paths). You did not author any of this; be adversarial.

Review the DESIGN stage (before any code): design.html (screens, data shown per role), docs/architecture.md, docs/specs/identity.md, delivery.md (offline sync), ledger.md, ops.md, notifications.md, devops.md, app-rider.md, app-admin.md. Skim others as needed.

Look for: authn/authz gaps (OTP brute force, JWT lifetime/refresh/revocation, role/scope escalation, admin ops vs finance separation), IDOR/ownership (shared-subscription members, riders seeing addresses outside route/date, cooks seeing customer PII beyond first name + dietary notes), PII exposure in UI screens/logs/notifications, payment webhook integrity & replay, ledger tampering/idempotency, offline sync abuse (forged action_ids, replay, device clock skew to fake on-time delivery, delivery proof forgery), trial/referral fraud, rate limiting, audit completeness, CSRF/XSS/CSP for SPAs, service worker cache of sensitive data on shared rider phones, secrets/config, data retention (DPDP Act).

Write docs/reviews/design-security.md: table of findings (ID SEC-nn, severity Critical/High/Medium/Low, location file/§ or screen, issue, concrete fix). Then a short "Must fix before implementation" list (Critical+High). No fluff. Reply with that must-fix list only.

- `Bash` cd "/Users/coditas/Documents/AI Engineer/session 4 " && ls docs docs/specs docs/reviews 2>&1; wc -l design.html docs/architecture.md docs/specs/*.md docs/contracts.md open-questions.md

> **tool result** docs:
> adr
> architecture.md
> contracts.md
> discovery
> requirements.md
> research
> reviews
> specs
> tests
> 
> docs/reviews:
> 
> docs/specs:
> _TEMPLATE.md
> app-admin.md
> app-cook.md
> app-customer.md
> app-rider.md
> capacity.md
> containers.md
> cooks.md
> delivery.md
> devops.md
> discovery.md
> fulfilment.md
> growth.md
> identity.md
> ledger.md
> menus.md
> notifications.md
> ops.md
> orders.md
> subscriptions.md
> support.md
> ui-system.md
>     1769 design.html
>       88 docs/architecture.md
>       39 docs/specs/_TEMPLATE.md
>      139 docs/specs/app-admin.md
>      137 docs/specs/app-cook.md
>      165 docs/specs/app-customer.md
>      158 docs/specs/app-ri … [+615 chars]

- `Bash` cd "/Users/coditas/Documents/AI Engineer/session 4 " && cat docs/architecture.md docs/specs/identity.md open-questions.md

> **tool result** <persisted-output>
> Output too large (32.3KB). Full output saved to: /Users/coditas/.claude/projects/-Users-coditas-Documents-AI-Engineer-session-4-/e03e7b81-7647-4539-ab56-9fe5fd3e8f9f/tool-results/b1fcb4u4l.txt
> 
> Preview (first 2KB):
> # Dabba — Architecture (Phase 1 research + Phase 2 modules)
> 
> ## ADRs
> 
> **ADR-01 Modular monolith API, four SPA clients.** One Fastify API (TypeScript) with strict module boundaries; four Vite+React apps. Reason: one source of business logic (capacity, ledger) across four interfaces; a 3-person ops team does not need microservices; modules can be extracted later.
> 
> * … [+1520 chars]

- `Bash` cd "/Users/coditas/Documents/AI Engineer/session 4 " && cat docs/specs/delivery.md docs/specs/app-rider.md

> **tool result** <persisted-output>
> Output too large (41.9KB). Full output saved to: /Users/coditas/.claude/projects/-Users-coditas-Documents-AI-Engineer-session-4-/e03e7b81-7647-4539-ab56-9fe5fd3e8f9f/tool-results/b27opv7nl.txt
> 
> Preview (first 2KB):
> # Delivery — Specification
> Requirements covered: RID-01, RID-02, RID-03, RID-04, RID-05, RID-06, RID-07 (recording side), ADM-04, FIN-06 (evidence), NFR-03, NFR-04, NFR-09
> Open questions touched: Q8, Q9, Q12, Q14, Q19, Q21 (+ new NQ-D1..D7, see §11)
> 
> ## 1. Purpose
> Riders, per-date routes (pickup stops grouped by kitchen, drop stops per order), pickup/delivery/fail … [+1474 chars]

- `Bash` cd "/Users/coditas/Documents/AI Engineer/session 4 " && cat docs/specs/ledger.md docs/specs/ops.md

> **tool result** <persisted-output>
> Output too large (52.7KB). Full output saved to: /Users/coditas/.claude/projects/-Users-coditas-Documents-AI-Engineer-session-4-/e03e7b81-7647-4539-ab56-9fe5fd3e8f9f/tool-results/bdtt2gprd.txt
> 
> Preview (first 2KB):
> # Ledger — Specification
> Requirements covered: FIN-01..FIN-09, CUS-03, CUS-11, COK-09, FUL-07, ADM-01 (pending payouts/refunds), NFR-02, NFR-05
> Open questions touched: Q4, Q5, Q6, Q7, Q8, Q9, Q10, Q11, Q13, Q14, Q18 (+ new LQ-1..LQ-6 at end)
> 
> ## 1. Purpose
> Single place where money moves. Append-only double-entry ledger in integer paise; payments via a gateway adap … [+1613 chars]

- `Bash` cd "/Users/coditas/Documents/AI Engineer/session 4 " && cat docs/specs/notifications.md docs/specs/devops.md docs/specs/app-admin.md

> **tool result** <persisted-output>
> Output too large (54.1KB). Full output saved to: /Users/coditas/.claude/projects/-Users-coditas-Documents-AI-Engineer-session-4-/e03e7b81-7647-4539-ab56-9fe5fd3e8f9f/tool-results/b2q6lkf3j.txt
> 
> Preview (first 2KB):
> # Notifications — Specification
> Requirements covered: ADM-06, COK-10, FUL-05, FUL-06, CUS-15, RID-05, NFR-03, NFR-05
> Open questions touched: Q8, Q12, Q15, DQ2, DQ6 (+ NQ-N1..N4 below)
> 
> ## 1. Purpose
> One place for (a) the per-user **in-app inbox** (customer, cook, rider, admin) and (b) **ops alerts** — typed, severity-ranked, deduplicated problems that the 3-person … [+1647 chars]

- `Read` /Users/coditas/.claude/projects/-Users-coditas-Documents-AI-Engineer-session-4-/e03e7b81-7647-4539-ab56-9fe5fd3e8f9f/tool-results/b1fcb4u4l.txt

> **tool result** 1	# Dabba — Architecture (Phase 1 research + Phase 2 modules)
> 2	
> 3	## ADRs
> 4	
> 5	**ADR-01 Modular monolith API, four SPA clients.** One Fastify API (TypeScript) with strict module boundaries; four Vite+React apps. Reason: one source of business logic (capacity, ledger) across four interfaces; a 3-person ops team does not need microservices; modules can be extracted later.
> 6	
> 7	**ADR-02 PostgreSQL; PGlite for dev/test.** Production: Postgres 16 via `DATABASE_URL` (`pg` pool). Dev + tests: `@electric-sql/pglite` (real Postgres compiled to WASM, in-process) — zero install, same SQL. Thin `Db` inte … [+33714 chars]

- `Read` /Users/coditas/.claude/projects/-Users-coditas-Documents-AI-Engineer-session-4-/e03e7b81-7647-4539-ab56-9fe5fd3e8f9f/tool-results/b27opv7nl.txt

> **tool result** 1	# Delivery — Specification
> 2	Requirements covered: RID-01, RID-02, RID-03, RID-04, RID-05, RID-06, RID-07 (recording side), ADM-04, FIN-06 (evidence), NFR-03, NFR-04, NFR-09
> 3	Open questions touched: Q8, Q9, Q12, Q14, Q19, Q21 (+ new NQ-D1..D7, see §11)
> 4	
> 5	## 1. Purpose
> 6	Riders, per-date routes (pickup stops grouped by kitchen, drop stops per order), pickup/delivery/failure recording with proof, and the offline action-sync protocol (ADR-08). Delivery is the source of truth for `picked_at` / `delivered_at` and the evidence timeline used by support for attribution (Q9). Delivery never moves … [+43622 chars]

- `Read` /Users/coditas/.claude/projects/-Users-coditas-Documents-AI-Engineer-session-4-/e03e7b81-7647-4539-ab56-9fe5fd3e8f9f/tool-results/bdtt2gprd.txt

> **tool result** 1	# Ledger — Specification
> 2	Requirements covered: FIN-01..FIN-09, CUS-03, CUS-11, COK-09, FUL-07, ADM-01 (pending payouts/refunds), NFR-02, NFR-05
> 3	Open questions touched: Q4, Q5, Q6, Q7, Q8, Q9, Q10, Q11, Q13, Q14, Q18 (+ new LQ-1..LQ-6 at end)
> 4	
> 5	## 1. Purpose
> 6	Single place where money moves. Append-only double-entry ledger in integer paise; payments via a gateway adapter; charge on delivery only (ADR-05); credits, refunds, weekly cook payouts, reversals, statements, reports and a reconciliation job that proves the books tally (T17).
> 7	
> 8	## 2. Functional requirements
> 9	| ID | Requireme … [+55010 chars]

- `Read` /Users/coditas/.claude/projects/-Users-coditas-Documents-AI-Engineer-session-4-/e03e7b81-7647-4539-ab56-9fe5fd3e8f9f/tool-results/b2q6lkf3j.txt

> **tool result** 1	# Notifications — Specification
> 2	Requirements covered: ADM-06, COK-10, FUL-05, FUL-06, CUS-15, RID-05, NFR-03, NFR-05
> 3	Open questions touched: Q8, Q12, Q15, DQ2, DQ6 (+ NQ-N1..N4 below)
> 4	
> 5	## 1. Purpose
> 6	One place for (a) the per-user **in-app inbox** (customer, cook, rider, admin) and (b) **ops alerts** — typed, severity-ranked, deduplicated problems that the 3-person ops team must see before a customer calls (T16, ADR-10). External channels (SMS / WhatsApp / push) sit behind an adapter interface; MVP ships the in-app inbox + a console adapter. This module stores and routes messages; i … [+56349 chars]

- `Bash` cd "/Users/coditas/Documents/AI Engineer/session 4 " && sed -n 1,80p docs/specs/growth.md; grep -n -i -E "bank|ifsc|upi|account_number|payout_method" docs/specs/cooks.md docs/specs/app-cook.md | head -30

> **tool result** # Growth — Specification
> Requirements covered: CUS-12, CUS-13, FIN-05, NFR-02, NFR-03
> Open questions touched: Q6, Q7, Q21 (+ new GRO-Q1..Q5 in §11)
> 
> ## 1. Purpose
> Free-trial eligibility with abuse prevention (pilot: one person took 4 trials, T13) and referrals: per-user codes, attribution, qualification, policy-driven rewards (default 0 — Q6) and reward history. Growth never decides amounts in code: all from policy.
> 
> ## 2. Functional requirements
> | ID | Requirement | Req |
> |---|---|---|
> | GRO-FR-1 | Check trial eligibility (read-only, with reason) for the current user + device + address (+ pay … [+6418 chars]

- `Bash` cd "/Users/coditas/Documents/AI Engineer/session 4 " && grep -n -i -E "seat|member|invite|owner" docs/specs/subscriptions.md | head -60

> **tool result** 6:Owns the customer's commitment to a cook: subscription, billing periods (price-locked), seats (shared subscriptions), the per-seat per-working-day schedule (`seat_days`), the working-day calendar, cutoffs, and capacity holds for scheduled meals. Moves no money itself: advance payment lands in `customer:{owner}:prepaid` via `ledger.recordPayment`; meals are charged only on DELIVERED by `orders` (ADR-05).
> 11:| A. **At subscribe/renew, for every scheduled seat-day of the period** (chosen) | Yes (ADR-03) | Yes: a paid seat-day always has a slot | Cook can't lower `max_meals` below committed (cap … [+8774 chars]

- `Bash` cd "/Users/coditas/Documents/AI Engineer/session 4 " && grep -n -i -E "cook.*(board|see|view)|firstName|first name|address|phone|seat label|notes" docs/specs/orders.md docs/specs/app-cook.md docs/specs/support.md docs/specs/containers.md docs/specs/fulfilment.md | head -60

> **tool result** docs/specs/orders.md:6:Turns the subscription schedule (`seat_days`) into one **meal order per seat per working day**, owns the order state machine, the cook order board (dietary notes, change visibility) and prep status. It is the only caller of `ledger.chargeDeliveredMeal`, and only on transition to DELIVERED (ADR-05).
> docs/specs/orders.md:14:| ORD-FR-4 | Apply seat-day changes after generation (skip, address, prefs/allergens). | CUS-06, CUS-07 |
> docs/specs/orders.md:15:| ORD-FR-5 | Cook order board per date: confirmed orders + provisional seat-days, dietary notes, counts by diet, change fla … [+10398 chars]

- `Bash` cd "/Users/coditas/Documents/AI Engineer/session 4 " && grep -n -i -E "payout|bank|document|storage|photo" docs/specs/cooks.md | head -20; grep -n -i -E "photo|evidence|description|attachment" docs/specs/support.md | head -15; grep -rn -i -E "UQ-05|localStorage|sessionStorage|cookie" docs/specs/app- … [+87 chars]

> **tool result** 6:Cook onboarding (profile, kitchen, documents), service area (pincode list + radius around kitchen), ops verification lifecycle, and unavailability periods. Source of truth for "is this cook active and does she serve this location / date". Does **not** own capacity (capacity module) or menus/plans (menus module).
> 12:| CKS-FR-2 | Cook uploads verification documents by reference: `id_proof`, `fssai_certificate`, `kitchen_photo`. | COK-01, Q17 |
> 24:| CKS-BR-2 | Submit requires (Q17 default checklist): display name, kitchen address with lat/lng, ≥1 `id_proof`, ≥1 `kitchen_photo`, service area non … [+5315 chars]

- `Bash` cd "/Users/coditas/Documents/AI Engineer/session 4 " && grep -n -o -E "<h[1-4][^>]*>[^<]{0,80}|<section[^>]*id=\"[^\"]*\"" design.html | head -80

> **tool result** 278:<h1>Dabba design board
> 293:<section role="tabpanel" id="p-customer"
> 295:<h2>Customer app
> 299:<h3 class="journey">1 · Sign in &amp; discover
> 308:<h3 class="h2" style="font-size:24px;line-height:32px">Ghar jaisa khana, every weekday
> 326:<h3>Enter code
> 345:<h3>Cooks near you
> 358:<h4>Sunita Kulkarni
> 369:<h4>Meera Jain
> 380:<h4>Lata Deshmukh
> 395:<h3>Sunita Kulkarni
> 401:<h4 id="cp-menu">This week · 16–20 Dec
> 410:<h4 id="cp-cap" class="lbl">Seats left · next 10 days
> 426:<h3>Plan &amp; pay
> 439:<h4 id="q-h" class="lbl">Quote
> 457:<h3>Free trial
> 478:<h3 class="journey">2 · Daily life — track, change,  … [+1981 chars]

- `Bash` cd "/Users/coditas/Documents/AI Engineer/session 4 " && sed -n 480,512p design.html; sed -n 575,600p design.html; sed -n 760,792p design.html; sed -n 980,1135p design.html | sed -e 's/<[^>]*>/ /g' | tr -s ' ' | grep -v '^ *$' | head -120

> **tool result** <figure>
>   <div class="phone" role="group" aria-label="Customer: Home, today's tracker">
>     <div class="sbar" aria-hidden="true"><span>12:41</span><span>4G ▮▮▮</span></div>
>     <header class="apphdr"><h3>Today · Wed 18 Dec</h3><button class="back" aria-label="Notifications, 1 new"><svg class="i" aria-hidden="true"><use href="#i-bell"/></svg></button></header>
>     <div class="scr">
>       <section class="card" aria-labelledby="h-s1">
>         <div class="row sb"><h4 id="h-s1">Ananya · your seat</h4><span class="chip c-info"><svg class="i" aria-hidden="true"><use href="#i-bike"/></svg>On the way< … [+12159 chars]

- `Bash` cd "/Users/coditas/Documents/AI Engineer/session 4 " && sed -n 1214,1769p design.html | sed -e 's/<[^>]*>/ /g' | tr -s ' ' | grep -v '^ *$' | grep -i -E "phone|\+91|reveal|address|otp|token|ifsc|upi|bank|audit|scope|finance|credit|reverse|refund|login" | head -50

> **tool result** Admin console (ops + finance) 
>  Desktop 1280 px frames shown scaled. Side nav, compact tables (36 px visual rows, 44 px hit areas). Every mutation asks for a reason and writes audit_log in the same transaction. Exception queue count is aria-live="polite" . 
>  Finance 
>  Audit log 
>  Payouts due Tue: ₹4,82,310.00 · 94 cooks Refund requests: 6 · ₹11,420.00 
>  Low Payout failed · Lata D. · bank IFSC 2 h Open 
>  Finance Ledger 
>  Finance Ledger 
>  Account Debit Credit 
>  cook_payable · Sunita K. ₹95.00 customer_credit · Ananya R. ₹95.00 
>  Resolve · credit ₹95.00 Escalate 
>  2 · Finance, policy &amp; audit  … [+1669 chars]

- `Bash` cd "/Users/coditas/Documents/AI Engineer/session 4 " && grep -n -i -E "hold|PENDING_PAYMENT|max_pending|expire" docs/specs/subscriptions.md | head -15; grep -n -i -E "rate|public|auth" docs/specs/discovery.md | head -8; grep -n -i -E "refund|cancel" docs/specs/subscriptions.md | sed -n 1,8p

> **tool result** 6:Owns the customer's commitment to a cook: subscription, billing periods (price-locked), seats (shared subscriptions), the per-seat per-working-day schedule (`seat_days`), the working-day calendar, cutoffs, and capacity holds for scheduled meals. Moves no money itself: advance payment lands in `customer:{owner}:prepaid` via `ledger.recordPayment`; meals are charged only on DELIVERED by `orders` (ADR-05).
> 15:Rules: one unit per seat per date (`capacity.reserve(cookId, date, seatCount, tx)`), all dates in one transaction, **ascending date order** (deadlock avoidance); any `false` → whole transa … [+5314 chars]

- `Write` /Users/coditas/Documents/AI Engineer/session 4 /docs/reviews/design-security.md

> **tool result** File created successfully at: /Users/coditas/Documents/AI Engineer/session 4 /docs/reviews/design-security.md (file state is current in your context — no need to Read it back)

### Assistant · 2026-12-17 05:36:00

I wrote the review to `/Users/coditas/Documents/AI Engineer/session 4 /docs/reviews/design-security.md`: 30 findings, 1 Critical, 12 High, 12 Medium, 5 Low. These 13 are the must-fix list:

1. **SEC-01 (Critical):** riders can brute-force the 4-digit delivery OTP (`delivery.md` DEL-BR-6). There is no attempt cap, and one sync batch can carry 100 `delivered` actions, so about 100 requests cover every code. That fakes a delivery and charges the customer. Fix: at most 3 failed OTPs per order, then lock and raise a critical alert that doesn't merge with earlier ones. Allow one OTP action per order per batch, rate-limit failures per rider, move to 6 digits and store an HMAC with a server secret.
2. **SEC-02 (High):** an ops admin can create a finance admin through `POST /admin/users` (`identity.md`). That breaks the ops/finance split, and no endpoint exists to change or remove scopes. Fix: granting finance needs a finance admin plus a second approver, add audited scope changes, and alert all admins.
3. **SEC-03 (High):** admin and finance log in with SMS OTP only, keep 30-day refresh tokens, and the status/scope check is only "MAY". Fix: second factor (TOTP or WebAuthn) for admins, 12 h absolute / 30 min idle sessions, and a per-request check of session, status and scopes.
4. **SEC-04 (High):** `GET /admin/users[/:id]` gives any admin, including finance, the raw phone, all addresses and dietary data. This bypasses the masked phone and audited reveal in `ops.md`. Fix: masked view only; full phone only through `/ops/customers/:id/reveal-phone`.
5. **SEC-05 (High):** the specs disagree on how the refresh token travels. `identity.md` puts it in the JSON body, the app specs use an httpOnly cookie, and `devops.md` sets CORS `credentials:false`. There is also no CSRF design. Fix: an `HttpOnly; Secure; SameSite=Strict` cookie on the `/auth` path, an Origin check plus a custom header, and CORS credentials only on `/auth/refresh` and `/auth/logout`.
6. **SEC-06 (High):** the rider controls both `deviceNow` and `occurredAt`, so they can backdate pickup or delivery. Blame shifts to the kitchen (the cook's payable is debited) and late compensation is avoided. Fix: server-signed time anchors plus a per-device sequence number, and late or backdated actions count as ambiguous, never charged to the cook.
7. **SEC-07 (High):** reception-handover proof is a typed name plus an optional photo, so the rider alone can trigger a charge. The specs also contradict each other on photo-upload order. Fix: mandatory camera photo with location check, and a customer "Not received" button that reverses the charge to prepaid. Fix the upload order.
8. **SEC-08 (High):** trial-abuse keys are easy to beat. The device "fingerprint" is a random UUID in localStorage, the address hash needs an exact match, and the payment instrument is optional. Fix: require a payment instrument for trials, fuzzy geo-cell address matching, velocity rules, and the same keys for referrals.
9. **SEC-09 (High):** unpaid subscriptions hold cook capacity for 15 minutes each with no per-user cap, so a script can lock a cook's whole month. Fix: one pending subscription per user and device, subscribe rate limits, shorter holds.
10. **SEC-10 (High):** nothing requires a second person for money actions. One finance admin can approve refunds, post unlimited ₹1L credits, reverse transactions and mark payouts paid. Fix: requester must differ from approver, dual approval above a threshold, daily caps, and alerts on manual credits and reversals.
11. **SEC-11 (High):** cook bank/UPI details are collected and used for payouts, but no spec covers storing or changing them, so an account takeover can divert payouts. Fix: encrypted storage, penny-drop check, and changes that need fresh OTP, ops approval and a 72 h cooling-off.
12. **SEC-12 (High):** there is no upload/storage spec. File references are only regex-checked, so one user can attach another's files (ID proofs, complaint photos). Public kitchen photos keep EXIF GPS, which leaks the cook's home. Fix: uploads tied to their owner, short-lived signed reads, EXIF stripping on re-encode, Aadhaar masking.
13. **SEC-13 (High):** DPDP Act basics aren't designed: no consent record, no retention or purge schedule for PII and health data, no erasure flow, no breach runbook. Fix: a data inventory with purge jobs, erasure by anonymising user rows while keeping ids for the ledger, and a 72 h breach runbook.
