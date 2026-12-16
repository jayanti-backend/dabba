# Customer App — Test Cases
Spec: `docs/specs/app-customer.md`. Tooling: vitest + Testing Library (component/integration with mocked `api-client` via MSW), Playwright e2e against API on PGlite seed. Fake clock for deadline tests.
**P0** = mandatory automated.

| ID | Type | Requirement/AC | Scenario | Preconditions | Steps | Expected |
|----|------|----------------|----------|---------------|-------|----------|
| CUSAPP-T-01 **P0** | e2e | FR-1 | OTP login happy path | new phone | enter phone → OTP `123456` (test env) | lands on `/onboarding`; access token only in memory (localStorage has no token) |
| CUSAPP-T-02 | negative | FR-1 | Wrong OTP 3 times | OTP requested | enter wrong code ×3 | inline error each time; after 3rd, returned to phone step |
| CUSAPP-T-03 | negative | FR-1 | OTP rate limit | server returns 429 `OTP_RATE_LIMITED` retryAfter=30 | tap Send | countdown "Try again in 30 s"; button disabled |
| CUSAPP-T-04 | integration | FR-2 | Discovery list renders ranked order + distance | 3 cooks mocked | open `/discover` | order as server; distance "1.2 km"; seats left shown |
| CUSAPP-T-05 **P0** | integration | AC-4 | Filters sent as query | — | select Jain + exclude peanut | request `diet=jain&excludeAllergens=peanut`; filter chips visible |
| CUSAPP-T-06 | edge | FR-2 | No cooks for address | empty result | open `/discover` | EmptyState with "change address" CTA |
| CUSAPP-T-07 | integration | FR-4 | Cook profile shows menu, plans, capacity strip | cook with 2 days full | open profile | full days labelled "Full" (text, not only colour) |
| CUSAPP-T-08 | edge | FR-4 | Menu unpublished | menu 404 | open profile | "Menu coming soon"; subscribe still possible only if plans exist |
| CUSAPP-T-09 **P0** | e2e | FR-5, AC-6 | Subscribe + mock pay success | cook with capacity | choose plan → quote → Pay → mock success | one `POST subscriptions` (single Idempotency-Key); confirmation shows first delivery date + deadlines |
| CUSAPP-T-10 **P0** | negative | FR-5, BR-6 | Capacity sells out at subscribe | server 409 `CAPACITY_EXHAUSTED` | tap Pay | message + capacity refetched; next available date suggested; no payment created |
| CUSAPP-T-11 | negative | FR-5 | Mock payment fails | mock outcome fail | pay | "Payment failed" + Retry creates new payment id; subscription not shown active |
| CUSAPP-T-12 | edge | FR-5 | Reload during payment confirmation | pending payment | reload `/pay/:id` | polling resumes from sessionStorage; ends in success state |
| CUSAPP-T-13 **P0** | security | BR-4, AC-5 | Trial CTA gated by server | eligibility false | open profile; also navigate directly to `/trial/:cookId` | no CTA; direct route shows neutral ineligible copy; `POST subscriptions/trial` not sent |
| CUSAPP-T-14 | integration | FR-6 | Trial booking success | eligible | book trial | order appears on Home for chosen date |
| CUSAPP-T-15 **P0** | unit | BR-1, AC-1 | Deadline label uses server value + offset | device clock +2 h wrong; server `changeDeadlineAt` = Tue 22:00 IST | render day | label "Change by Tue 22:00"; enabled per server time, not device time |
| CUSAPP-T-16 **P0** | integration | BR-2, AC-2 | Late-skip window | now between change cutoff and late-skip cutoff (fake clock) | open day | only "Skip (no charge)" enabled; address + pause disabled with reason text |
| CUSAPP-T-17 **P0** | negative | AC-3 | Cutoff passes with dialog open | deadline in 5 s | open skip dialog, wait, confirm; server 409 `CUTOFF_PASSED` | day shows Locked; no optimistic "Skipped" remains; toast with deadline time |
| CUSAPP-T-18 | integration | FR-8 | Undo skip before cutoff | skipped day, deadline open | tap Undo | `DELETE subscriptions/:id/skips/:date`; status back to Scheduled |
| CUSAPP-T-19 | integration | FR-8 | Address override for one day | 2 addresses | change Wed address | `PUT …/address-overrides/:date`; only Wed shows new address |
| CUSAPP-T-20 | negative | FR-8 | Override to unserviceable address | server `ADDRESS_NOT_SERVICEABLE` | save | error + "Skip this day instead" option |
| CUSAPP-T-21 | integration | FR-8 | Pause range + resume | active sub | pause Mon–Fri next week, then resume | calendar shows Paused days; resume restores future days after deadline rules |
| CUSAPP-T-22 | edge | BR-9 | Holiday display | rules include holiday Thu | open calendar | Thu "No delivery (holiday)", no actions |
| CUSAPP-T-23 **P0** | integration | FR-7, AC-7 | Today tracker + replacement opt-out | order REALLOCATING | open Home, tap "Skip instead" | confirm dialog states "no charge"; `POST orders/:id/replacement-opt-out`; status Skipped |
| CUSAPP-T-24 | integration | FR-7 | UNFULFILLED copy | order UNFULFILLED | open Home | "Not delivered today — you won't be charged" |
| CUSAPP-T-25 | integration | FR-9 | Owner invites member by phone | seats available | invite +919xxxxxxxxx | invite listed "Pending"; seats-full disables invite |
| CUSAPP-T-26 **P0** | security | AC-8, Perm | Member cannot see wallet/payments | logged in as member | open `/wallet`, `/payments` | owner-managed message; no `ledger/*` requests sent; direct API 403 handled as "not available" |
| CUSAPP-T-27 | security | Perm | IDOR: open another user's subscription | URL with foreign id; server 404 | navigate | generic "This isn't available"; no data rendered |
| CUSAPP-T-28 | integration | FR-9 | Member sets allergens; conflict warning | cook menu has peanut | add peanut allergen | warning shown before save |
| CUSAPP-T-29 **P0** | unit | AC-9 | Money rendering | entries 8500, 0, -2125 paise | render statement | "₹85.00", "₹0.00", "−₹21.25"; tabular numerals |
| CUSAPP-T-30 | integration | FR-10 | Refund request | credit balance > 0 | request refund | `POST ledger/me/refund-requests` with Idempotency-Key; status "Requested" |
| CUSAPP-T-31 | integration | FR-11 | Report missing meal | order DELIVERY_FAILED/late | submit complaint | complaint appears with status "Open"; double submit → existing opened |
| CUSAPP-T-32 | integration | FR-11 | Allergen complaint shows urgent path | — | choose allergen type | urgent helpline banner rendered with `role=alert` |
| CUSAPP-T-33 | negative | FR-12 | Rate twice | server 409 `ALREADY_RATED` | submit rating | existing rating shown read-only |
| CUSAPP-T-34 | integration | FR-13 | Referral with ₹0 reward | Q6 default | open `/referrals` | code + share; rewards "coming soon", no fake amounts |
| CUSAPP-T-35 **P0** | security | AC-10 | Logout clears state | logged in | logout, press Back | `/login`; sessionStorage + cache empty; device UUID retained |
| CUSAPP-T-36 | security | FR-11 | XSS in cook bio/complaint note | bio contains `<script>` | render | rendered as text |
| CUSAPP-T-37 | e2e | NFR-07 | Accessibility scan | key screens | axe on Home, Discover, Calendar, Wallet | zero serious/critical; focus moves to h1 on route change |
| CUSAPP-T-38 | edge | FR-7 | 401 mid-session | access token expired | perform action | silent refresh once, request replayed; on refresh failure → `/login?next=` |
