# Admin App — Test Cases
Spec: `docs/specs/app-admin.md`. Tooling: vitest + Testing Library + MSW (incl. mocked SSE); Playwright e2e at 1440×900 against PGlite seed with admin users (ops-only, finance-only, both). **P0** = mandatory automated.

| ID | Type | Requirement/AC | Scenario | Preconditions | Steps | Expected |
|----|------|----------------|----------|---------------|-------|----------|
| ADMAPP-T-01 | e2e | FR-1 | Admin OTP login | allow-listed admin | login | dashboard; nav matches scopes |
| ADMAPP-T-02 **P0** | security | FR-1 | Non-admin role blocked | customer phone | login to admin app | "No access"; no admin API calls succeed |
| ADMAPP-T-03 **P0** | e2e | AC-1, FR-2 | Dashboard tiles for date | seed day with mixed statuses | open `/?date=` | all ADM-01 tiles show seeded values; tile click → filtered list |
| ADMAPP-T-04 | negative | FR-2 | One tile endpoint fails | MSW partial failure | load | failing tile "—" + Retry; others render |
| ADMAPP-T-05 **P0** | integration | AC-2, FR-3 | New alert via SSE | SSE mock | push `no_replacement` event | row appears < 5 s; assertive announcement; tab title badge |
| ADMAPP-T-06 | integration | BR-7 | SSE down → polling | SSE errors | wait 15 s | polling request; "Live updates paused" badge |
| ADMAPP-T-07 | edge | Edge | Two admins resolve same alert | server 409 | resolve | "Resolved by <name> at hh:mm"; row updates |
| ADMAPP-T-08 **P0** | integration | FR-4, Q17 | Approve cook verification with reason | pending cook | approve with checklist + reason | `POST ops/cooks/:id/verification`; status Approved; audit row visible |
| ADMAPP-T-09 | negative | FR-4 | Capacity below allocated | 12 allocated | set 10 | inline `CAPACITY_BELOW_ALLOCATED` |
| ADMAPP-T-10 | integration | FR-4 | Declare unavailability on cook's behalf | cook with orders | declare tomorrow | alert + reallocation run link appears |
| ADMAPP-T-11 **P0** | security | BR-8 | PII masked + reveal audited | customer detail | click Reveal | phone shown; `POST ops/customers/:id/reveal-phone` sent; audit entry `pii.reveal` |
| ADMAPP-T-12 | integration | FR-5 | Skip on behalf of customer | future day | skip with reason | calendar updated; audit entry has reason |
| ADMAPP-T-13 | integration | FR-6 | Rider list shows last sync + pending | rider with conflict | open `/riders` | last sync time + "1 conflict" link |
| ADMAPP-T-14 | integration | FR-7 | Generate + assign + publish routes | unassigned orders | generate, assign rider, publish | routes published; unassigned count 0 |
| ADMAPP-T-15 | negative | FR-7 | Concurrent route edit | server 409 `ROUTE_VERSION_CONFLICT` | reorder stops | reload prompt with diff; no silent overwrite |
| ADMAPP-T-16 **P0** | e2e | FR-8 | Trigger reallocation and watch status | cook unavailable, 5 orders | trigger run | per-order statuses progress to assigned/unfulfilled; counts match tile |
| ADMAPP-T-17 **P0** | integration | AC-5, BR-5 | Hard-filtered candidates not selectable | candidate with peanut dish for peanut-allergic seat | open candidates | row disabled with "Allergen: peanut"; score breakdown shown for eligible rows |
| ADMAPP-T-18 | negative | Edge | Assign when capacity just taken | 409 `CAPACITY_EXHAUSTED` | assign | candidates refresh; message |
| ADMAPP-T-19 | edge | Edge | Duplicate reallocation trigger | run exists | trigger again | navigates to existing run |
| ADMAPP-T-20 **P0** | integration | FR-9 | Complaint attribution + evidence | late delivery, `picked_at` after slot | open complaint | timeline shows slots vs actuals; system attribution "Rider"; compensation preview per policy |
| ADMAPP-T-21 **P0** | integration | AC-6, FR-9 | Override attribution requires reason | — | override to Kitchen without reason | blocked; with reason → resolve call includes reason; audit shows before/after |
| ADMAPP-T-22 **P0** | security | AC-3, BR-2 | Ops-only user cannot access finance | ops scope only | navigate `/finance/ledger` | "Needs finance access"; zero `ledger/admin/*` requests |
| ADMAPP-T-23 **P0** | security | BR-2 | Finance-only user cannot mutate ops | finance scope | open cook detail | approve/suspend/capacity controls absent; direct API 403 rendered gracefully |
| ADMAPP-T-24 **P0** | integration | AC-7, BR-3 | Ledger read-only except Reverse | transactions exist | open ledger | no edit/delete; Reverse requires reason; reversal txn appears linked |
| ADMAPP-T-25 | negative | FR-10 | Reverse twice | 409 `ALREADY_REVERSED` | reverse | link to reversal |
| ADMAPP-T-26 **P0** | integration | FR-10 | Weekly payout run idempotent | week with deliveries | run twice | second shows existing run; per-cook totals = sum of statement lines |
| ADMAPP-T-27 | integration | FR-10 | Refund approve | requested refund | approve with reason | status Approved; ledger entry visible |
| ADMAPP-T-28 **P0** | integration | AC-8 | Reconciliation failure drill-down | seeded mismatch | open month | failed check with diff ₹ and links to transactions |
| ADMAPP-T-29 **P0** | unit | BR-6 | Rupee → paise parsing | inputs "85", "85.5", "85.505", "-1", "1,000.00" | parse | 8500, 8550, error, error, 100000 |
| ADMAPP-T-30 **P0** | integration | AC-4, FR-11 | Policy list shows Q-IDs + OPEN banner | policies seeded | open `/policies` | e.g. `trial.meals` shows "Q7" link + OPEN banner |
| ADMAPP-T-31 **P0** | integration | FR-11, BR-4 | New policy version | `cutoff.change_hours_before_delivery_day` | set 12, effective tomorrow, reason | new version listed; old version read-only; diff in history |
| ADMAPP-T-32 | negative | BR-4 | Invalid policy value | percent key | enter 150 | schema error inline; no request |
| ADMAPP-T-33 | integration | FR-12 | Audit filter + diff | actions done above | filter entity=cook | entries with actor, reason, before/after diff |
| ADMAPP-T-34 | integration | FR-13 | Missing containers list | container overdue | open `/containers` | row with days overdue; resolve with reason |
| ADMAPP-T-35 | e2e | NFR-07 | Keyboard + axe | dashboard, tables, dialogs | tab through; run axe | visible focus; dialogs trap focus; zero serious violations; sortable headers `aria-sort` |
| ADMAPP-T-36 | edge | Edge | Idle timeout | idle 30 min (fake timers) | wait | warning dialog 2 min, then logout; tokens cleared |
