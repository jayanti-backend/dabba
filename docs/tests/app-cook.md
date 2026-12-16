# Cook App — Test Cases
Spec: `docs/specs/app-cook.md`. Tooling: vitest + Testing Library + MSW; Playwright e2e (mobile viewport 360×740) against PGlite seed. **P0** = mandatory automated.

| ID | Type | Requirement/AC | Scenario | Preconditions | Steps | Expected |
|----|------|----------------|----------|---------------|-------|----------|
| COKAPP-T-01 **P0** | e2e | FR-1, FR-2 | OTP login → onboarding → submit | new cook phone | complete 10 steps, submit | `POST cooks/me/submit-verification`; `/status` shows Pending |
| COKAPP-T-02 | edge | FR-2 | Resume onboarding after app close | draft at step 6 | reopen app | returns to step 6; ID/bank fields empty (not stored locally) |
| COKAPP-T-03 | negative | FR-2 | Photo upload fails | upload 500 | add kitchen photo | only that photo shows Retry; other inputs preserved |
| COKAPP-T-04 | security | FR-3 | Unverified cook opens Today | status pending; API 403 `COOK_NOT_VERIFIED` | open `/` | redirect `/status` |
| COKAPP-T-05 | integration | FR-4 | Add dish with allergens | — | add "Peanut chutney", tick peanut | saved; allergen icon + word shown on dish card |
| COKAPP-T-06 | integration | FR-5 | Copy last week + publish | last week published | Copy → Publish → confirm | `copy-from-previous` then `publish`; status "Published" |
| COKAPP-T-07 | negative | BR-6 | Edit locked day | Mon has CONFIRMED orders | change Mon dish | Mon shows lock + "Orders confirmed — can't change"; server 409 handled |
| COKAPP-T-08 | negative | FR-4 | Archive dish used this week | 409 `ITEM_IN_USE` | archive | message shown, dish remains |
| COKAPP-T-09 **P0** | integration | FR-6, AC-4 | Price change shows effective date and net | server returns `effectiveFrom`, `cookNetPaise` | change ₹100→₹120 | confirm screen old→new, "Applies from <date>", "You get ₹102.00"; values from server only |
| COKAPP-T-10 **P0** | integration | FR-7, AC-3 | Capacity cannot go below booked | allocated 12 | press minus from 15 | stepper disabled at 12; label "Already booked: 12" |
| COKAPP-T-11 **P0** | negative | BR-1 | Server rejects capacity below allocated (race) | UI thinks allocated 10, server 12 | set 11 | 409 `CAPACITY_BELOW_ALLOCATED` → refetch, shows 12 |
| COKAPP-T-12 | integration | FR-7 | Per-date override | default 15 | set Fri = 8 | `PUT capacity/me/days/:date`; Fri shows 8, others 15 |
| COKAPP-T-13 **P0** | e2e | FR-8, AC-2 | I can't cook tomorrow, with consequence preview | 12 meals tomorrow | tap I can't cook → Tomorrow → Sick → preview | preview shows 12 meals, replacement copy, no-pay copy; Confirm disabled until preview loaded; confirm sends Idempotency-Key; list shows range with coverage |
| COKAPP-T-14 **P0** | negative | FR-8 | Preview unavailable offline | network down | attempt flow | Confirm not possible; "Call Dabba" button shown |
| COKAPP-T-15 | negative | FR-8 | Double tap confirm | — | tap Yes twice | single request (same Idempotency-Key), button busy |
| COKAPP-T-16 | validation | FR-8 | Range > 30 days / no reason | — | pick 40 days / skip reason | Next disabled with explanation |
| COKAPP-T-17 | edge | FR-8 | I can't cook for today after Preparing | board PREPARING | declare today | preview copy reflects server message for prepared meals |
| COKAPP-T-18 **P0** | integration | FR-9, AC-1 | Board group counts + allergen chips | 10 Veg, 3 Jain, 2 No-peanut | open Today | tiles 10/3/2; No-peanut cards show danger chip at top with icon + text |
| COKAPP-T-19 **P0** | security | AC-7, Perm | No PII beyond first name | mocked payload incl. phone/address | render board | phone/address not in DOM; contract test: API response lacks these fields |
| COKAPP-T-20 | integration | FR-9, BR-3 | Bulk prep status | all CONFIRMED | Start cooking → Ready | statuses advance; Handed over not tappable |
| COKAPP-T-21 | negative | BR-3 | Invalid transition | server 409 `INVALID_TRANSITION` | tap Ready on cancelled order | board refetched; card shows Cancelled |
| COKAPP-T-22 | edge | FR-9 | Late skip arrives while board open | poll returns one SKIPPED | wait for poll | count decrements; card "Skipped" text + strikethrough; polite announcement |
| COKAPP-T-23 | edge | FR-9 | Reallocated-in order | poll adds order with `reallocated:true`, Jain | wait | "New" badge; Jain group +1; announcement |
| COKAPP-T-24 | edge | FR-9 | Board offline | cached board, network down | reload | last saved board + "Last updated hh:mm"; actions disabled with reason |
| COKAPP-T-25 | integration | FR-10 | Tomorrow before vs after cutoff | fake clock | open before/after 22:00 | "May change till 22:00" vs "Final" (labels from server) |
| COKAPP-T-26 **P0** | unit | FR-11 | Earnings money rendering | earnings in paise incl. deduction | render | ₹ with 2 decimals; deductions labelled with reason (e.g. "Late meal compensation") |
| COKAPP-T-27 | integration | FR-11 | Payout statement | payout exists | open statement | line items sum equals payout amount shown |
| COKAPP-T-28 **P0** | unit | AC-6, FR-13 | i18n completeness | `en.json`, `hi.json` | key-diff check + render with `hi` | no missing keys; no hard-coded strings (lint rule) |
| COKAPP-T-29 | edge | FR-13 | 40% longer strings | pseudo-locale | render all screens | no clipped button labels; layout wraps |
| COKAPP-T-30 **P0** | e2e | AC-5, NFR-08 | Target size + icon pairing | — | measure all interactive elements on 5 main screens | all ≥ 56×56; every button has icon + visible text; axe zero serious |
| COKAPP-T-31 | security | Perm | IDOR other cook's payout | URL with foreign payoutId → 404 | open | generic not available |
| COKAPP-T-32 | security | — | Logout on shared phone | logged in, board cached | logout | sessionStorage board + drafts cleared; locale kept |
