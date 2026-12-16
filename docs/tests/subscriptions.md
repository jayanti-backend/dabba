# Subscriptions — Test Cases
Spec: `docs/specs/subscriptions.md`. Clock injected (ADR-12); policies seeded with open-questions.md defaults unless stated. "Cutoff(D)" = 22:00 IST D-1; "late(D)" = 07:00 IST D. **P0** = mandatory automated.

| ID | Type | Requirement/AC | Scenario | Preconditions | Steps | Expected |
|---|---|---|---|---|---|---|
| SUB-T-01 **P0** | integration | SUB-AC-1, CUS-03 | Subscribe 2 seats reserves capacity on every scheduled date | Cook cap 10/date, Mon–Fri, no holidays, period with 22 working days | POST /subscriptions 2 seats | 201; 44 seat_days SCHEDULED `capacity_held`; allocated=2 on each of 22 dates, 0 on weekends; amount_due=44×price |
| SUB-T-02 **P0** | integration | SUB-AC-2, COK-05 | Partial capacity → all-or-nothing | One date allocated 9/10 | Subscribe 2 seats | 409 CAPACITY_UNAVAILABLE `details.dates=[that date]`; allocated unchanged on all dates; no rows created |
| SUB-T-03 | integration | SUB-BR-9 | excludeUnavailableDates | Cook unavailable on 1 date | Subscribe with `excludeUnavailableDates=true` | 201; `excludedDates=[d]`; 21 working dates scheduled; amount reflects 21 |
| SUB-T-04 **P0** | integration | NFR-01 | Concurrent subscribes for last slot | Cap 10, allocated 9 on all dates | 2 customers subscribe 1 seat in parallel (Promise.all) | Exactly one 201, one 409; allocated=10 everywhere; CHECK never violated |
| SUB-T-05 **P0** | integration | SUB-AC-3, FIN-02 | Payment captured activates | PENDING_PAYMENT period | Emit `payment.captured` {referenceId=periodId} | Subscription ACTIVE; period PAID; funded=amount; no revenue entries in ledger |
| SUB-T-06 **P0** | edge | §11 | Duplicate payment.captured | Activated period | Replay same event | No-op; status unchanged; no second funded increment |
| SUB-T-07 **P0** | integration | SUB-AC-4 | Payment hold expiry | `payment_hold_minutes=15`, unpaid | Advance clock 16 min, run `expirePaymentHolds` | PAYMENT_EXPIRED; allocated back to prior values; seat_days CANCELLED |
| SUB-T-08 | edge | §11 | Payment after hold expiry, capacity gone | Expired; slot taken by other customer | Emit `payment.captured` | PAYMENT_EXPIRED kept; prepaid holds amount; settlement per Q4 (credit by default); owner + ops notified |
| SUB-T-09 | integration | SUB-BR-7 | Credit applied first | Owner credit 5000, total 44000 | Subscribe | amount_due=39000; ledger post credit→prepaid 5000 key `sub-credit:{periodId}` |
| SUB-T-10 | edge | SUB-BR-7 | Credit covers full amount | Credit ≥ total | Subscribe | No payment intent; ACTIVE immediately |
| SUB-T-11 **P0** | integration | SUB-AC-5, CUS-06 | Skip before cutoff releases capacity | ACTIVE; now < Cutoff(D) | POST skip D | Seat-day SKIPPED; allocated −1; after D passes no ledger charge for that seat-day |
| SUB-T-12 **P0** | integration | SUB-AC-6, Q2 | Late skip window | Order CONFIRMED for D; now = 06:30 D | POST skip | 200 `late=true`; order SKIPPED; capacity released; cook LATE_SKIP notify; no charge |
| SUB-T-13 **P0** | negative | SUB-AC-6 | Skip after late cutoff | now = 07:01 D | POST skip | 409 CUTOFF_PASSED; order unchanged |
| SUB-T-14 | unit | SUB-BR-2 | Cutoff computation follows policy | `cutoff.change_hours_before_delivery_day=10`, window 12:00 | getCutoffs(D) | changeCutoffAt = 02:00 IST D; lateSkipUntil = 07:00 D (Asia/Kolkata, not UTC) |
| SUB-T-15 | unit | SUB-BR-3, Q3 | Late-skip cook compensation policy | `late_skip.cook_compensation_pct=50` | Late skip | `ledger.compensateLateSkip` called with 50% of cook price, idempotent; pct=0 → not called |
| SUB-T-16 | integration | SUB-FR-5 | Unskip before cutoff re-reserves | Skipped D, slot free | DELETE skip | SCHEDULED, allocated +1 |
| SUB-T-17 | negative | SUB-FR-5 | Unskip when cook full | Skipped D, cook now full | DELETE skip | 409 CAPACITY_UNAVAILABLE; stays SKIPPED |
| SUB-T-18 **P0** | integration | SUB-AC-8, CUS-05 | Pause then partial resume | Pause D1..D5; D4 filled by others | Resume from D3 | D3,D5 SCHEDULED (+1 each); D4 PAUSED in `unavailableDates`; D1,D2 PAUSED |
| SUB-T-19 | negative | SUB-BR-2 | Pause starting inside cutoff | now > Cutoff(D) | Pause from D | 409 CUTOFF_PASSED |
| SUB-T-20 | negative | API | Overlapping pause | Pause D1..D5 exists | Pause D3..D8 | 409 PAUSE_OVERLAP |
| SUB-T-21 **P0** | integration | CUS-07, SUB-BR-10 | Per-day address override | Seat default A; address B served | PUT address B for D | Seat-day address B, `address_overridden`; other days A; order (if generated) gets B |
| SUB-T-22 | negative | SUB-BR-10 | Unserviceable override | Address outside cook area | PUT address | 422 ADDRESS_NOT_SERVICEABLE |
| SUB-T-23 **P0** | security | NFR-03 | IDOR: override with another user's address | Address owned by stranger | PUT address | 422 ADDRESS_NOT_OWNED |
| SUB-T-24 **P0** | integration | SUB-AC-7, Q16 | Price lock per period | ACTIVE at P=8000 | Cook sets plan price 9000; deliver meal; renew | Delivered order billed 8000; new period price 9000 |
| SUB-T-25 | integration | SUB-FR-9 | Renewal reserves capacity & pays | Last week of period | POST renew | Period 2 PENDING_PAYMENT with dates end+1..; capacity reserved; second renew → 409 RENEWAL_EXISTS |
| SUB-T-26 **P0** | integration | SUB-AC-9, Q4 | Period settlement credit | Period ended: 20 delivered, 2 skipped; action=credit | Run settleEndedPeriods twice | prepaid→credit 2×P posted once; period SETTLED |
| SUB-T-27 | integration | Q4 | Settlement refund action | `balance.period_end_action=refund` | Run settlement | `ledger.requestRefund` with unused amount; no credit post |
| SUB-T-28 **P0** | integration | SUB-FR-10 | Cancel releases future capacity | ACTIVE; orders for tomorrow generated | Cancel settlement=refund | Future changeable seat-days CANCELLED, released; tomorrow's order intact; settlement deferred until orders terminal then refund requested |
| SUB-T-29 | integration | CUS-10, Q13 | Shared subscription: member accept | Owner invites phone X | User X accepts | seat.member_user_id=X; X sees subscription with own seat only |
| SUB-T-30 **P0** | security | SUB-AC-10 | Member cannot act on other seat / owner actions | X member of seat A | X skips seat B; X pauses; X GETs balances | 403, 403, balances absent |
| SUB-T-31 | integration | Q13 | Per-seat consumption & prefs | Seat A jain, seat B peanut allergy | Generate & deliver | Orders carry per-seat diet/allergens; GET shows per-seat delivered/skipped counts; all charges on owner prepaid |
| SUB-T-32 | negative | SUB-BR-11 | Remove last seat | 1 seat | DELETE seat | 409 LAST_SEAT |
| SUB-T-33 | integration | SUB-BR-11 | Remove seat releases capacity | 2 seats | DELETE seat B | B's future changeable days CANCELLED, released 1/date |
| SUB-T-34 | integration | Q12, SUB-BR-17 | Holiday added | Seat-days on D, before cutoff | Ops POST holiday D | Seat-days HOLIDAY, released, audit row |
| SUB-T-35 | negative | SUB-BR-17 | Holiday after cutoff | now > Cutoff(D) | POST holiday D | 409 HOLIDAY_AFTER_CUTOFF |
| SUB-T-36 | unit | SUB-BR-1 | Working days respect policy weekdays | `calendar.working_weekdays=[1..6]` | workingDays(month) | Saturdays included, holidays excluded |
| SUB-T-37 | integration | CUS-12, SUB-BR-16 | Trial subscription | Eligible user | POST trial=true, 1 seat | ACTIVE, no payment intent, `trial.meals` seat-days, funding trial |
| SUB-T-38 | negative | Q7 | Trial with 2 seats / ineligible | — | POST trial=true 2 seats; ineligible user | 400 VALIDATION_ERROR; 403 TRIAL_NOT_ELIGIBLE, no capacity reserved |
| SUB-T-39 | security | NFR-03 | Unauthenticated / cook role | — | Cook JWT calls POST /subscriptions | 401 / 403 |
| SUB-T-40 | negative | §8 | Invalid input | — | start date in past, Saturday, allergen "xyz", 0 seats | 400 VALIDATION_ERROR / START_DATE_INVALID |
| SUB-T-41 | edge | §8 | Idempotent create | — | Same idempotencyKey twice | Same 201 body; capacity reserved once |
| SUB-T-42 | edge | ORD-BR-7 | Allergen added after cutoff propagates | Order CONFIRMED D | PATCH seat allergens +peanut | Seat updated; `orders.applySeatDayChange(prefs)` called for D's order |
| SUB-T-43 | integration | Q10 | Opt-out flag | — | PATCH settings replacementOptOut=true | `getSubscriptionSummary` returns true |
