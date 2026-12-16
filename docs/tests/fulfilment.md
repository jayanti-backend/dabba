# Fulfilment — Test Cases
Spec: `docs/specs/fulfilment.md`. Real `capacity` module on PGlite for concurrency cases (no mocks of `capacity.reserve`); discovery may be stubbed with deterministic scores. **P0** = mandatory automated.

| ID | Type | Requirement/AC | Scenario | Preconditions | Steps | Expected |
|---|---|---|---|---|---|---|
| FUL-T-01 **P0** | integration | FUL-AC-1, FUL-01..05 | Happy-path reallocation | Cook A 5 CONFIRMED on D; cook B compatible, 5 free | Emit cook.unavailable(A, D) | 5 orders CONFIRMED cook_id=B; A.allocated −5; B.allocated +5; 5 order_reallocations ASSIGNED; notifies to customers, A, B; ops info alert |
| FUL-T-02 **P0** | integration | FUL-BR-1(e), FUL-AC-2 | Allergen hard filter | Seat peanut; only candidate menu has peanut | Reallocate | Candidate FILTERED reasons [ALLERGEN]; order UNFULFILLED |
| FUL-T-03 **P0** | integration | FUL-BR-1(e) | Jain hard filter | Seat jain; candidate menu has onion | Reallocate | Filtered DIET; never assigned regardless of score |
| FUL-T-04 | integration | FUL-BR-1(e) | Unpublished menu = incompatible | Candidate no menu for D | findCandidates | Filtered MENU_NOT_PUBLISHED |
| FUL-T-05 | integration | FUL-BR-1(a,b) | Inactive / unverified / unavailable cook | 3 such cooks | findCandidates | All filtered with respective reasons |
| FUL-T-06 | integration | FUL-BR-1(d) | Service area | Candidate doesn't serve order address | findCandidates | Filtered AREA |
| FUL-T-07 | integration | FUL-BR-1(c) | Original cook excluded | Original cook re-marked available mid-run | Reallocate | Original never a candidate |
| FUL-T-08 **P0** | integration | FUL-BR-2, Q20 | Fair rank order respected | B score 0.8, C 0.6 both compatible | Reallocate 1 order | Assigned to B; attempt rows rank 1 |
| FUL-T-09 | integration | FUL-BR-3 | Fallback to next on no capacity | B full (remaining stale 1 but reserve fails), C free | Reallocate | Attempt B NO_CAPACITY, assigned C |
| FUL-T-10 | integration | FUL-BR-3 | max_candidates limit | `fulfilment.max_candidates_per_order=2`, 3 candidates, first 2 full | Reallocate | Escalated after 2 attempts |
| FUL-T-11 **P0** | integration | FUL-06, FUL-AC-4 | Escalation | No eligible cook | Reallocate | Order UNFULFILLED; capacity at A released; alert REALLOCATION_ESCALATED (high); customer MEAL_UNFULFILLED; ledger has no charge ever |
| FUL-T-12 **P0** | integration | FUL-AC-3, NFR-01 | [concurrency] Two reallocation runs compete for last slot | A and B unavailable on D, 1 order each; C has 1 slot; no other candidates | Run both concurrently | Exactly one order assigned to C; other UNFULFILLED; C.allocated = max_meals |
| FUL-T-13 **P0** | integration | NFR-01, risk §6 | [concurrency] Reallocation vs new subscription on last slot | C 1 slot on D; customer subscribes to C for period containing D | Run reallocation ‖ subscribe | Exactly one succeeds; loser: subscribe 409 CAPACITY_UNAVAILABLE or reallocation picks next/escalates; C never over |
| FUL-T-14 **P0** | integration | FUL-BR-7, FUL-AC-7 | [concurrency] Duplicate trigger for same cook/date | — | Emit cook.unavailable twice concurrently + ops POST reallocate | One RUNNING run (others get existing runId / RUN_IN_PROGRESS); each order processed once; capacity counters equal single processing |
| FUL-T-15 **P0** | integration | FUL-BR-7 | [concurrency] Stress: 20 parallel runs × 50 orders, shared candidate pool | Random capacities | Run all | Σ allocated per (cook,D) ≤ max_meals; every order ends CONFIRMED/UNFULFILLED/SKIPPED exactly once; no order with two holds |
| FUL-T-16 **P0** | integration | FUL-FR-8, Q10 | Customer opt-out | replacementOptOut=true | Reallocate | Order SKIPPED reason COOK_UNAVAILABLE_OPT_OUT; capacity released; no candidate search; MEAL_SKIPPED_OPT_OUT; no charge |
| FUL-T-17 **P0** | integration | FUL-AC-5, FUL-07 | Price difference to subsidy | Billed 8000; C price 9000 | Reallocate to C, deliver | order cook_price=9000; subsidy_paise=1000; ledger: customer prepaid −8000, C payable per commission on 9000, 1000 on `platform:replacement_subsidy`; txn balances |
| FUL-T-18 | integration | FUL-BR-4 | Cheaper replacement | Billed 8000; C price 7000 | Reallocate, deliver | subsidy_paise=−1000 recorded; customer still billed 8000 |
| FUL-T-19 **P0** | integration | FUL-FR-1 | Unavailability for future range triggers early generation | A unavailable D+2..D+4, seat-days only | Emit event | Orders generated for A only on those dates; reallocated; customers notified now |
| FUL-T-20 | integration | FUL-FR-2 | PREPARING order before latest time | PREPARING, now 09:00 | Mark A unavailable | Reallocated; A's unit released |
| FUL-T-21 **P0** | integration | FUL-BR-6 | After latest reallocation time | now 10:00 > 09:30 | Mark A unavailable for today | Orders UNFULFILLED; critical alert; outcome TOO_LATE |
| FUL-T-22 | integration | FUL-FR-2 | READY / PICKED_UP not affected | Orders READY | Mark A unavailable | Not claimed; ops alert lists them |
| FUL-T-23 | edge | §11 | Customer skips during reallocation | Order REALLOCATING claimed by run | Customer skip, then run completes | Skip wins or run wins; capacity released once; no double hold |
| FUL-T-24 | edge | §11 | Replacement cook later unavailable | Order moved A→C | C unavailable D | Re-reallocated excluding A and C |
| FUL-T-25 | integration | FUL-BR-5 | Flatmates kept together | 3 seats same address | Reallocate | All 3 to same cook when it has ≥3 slots |
| FUL-T-26 **P0** | edge | FUL-BR-9, §9 | Run crash midway recovered | Exception after 2 of 5 orders | Sweeper runs | Run FAILED + critical alert; next run finishes remaining 3; no double reservation for first 2 |
| FUL-T-27 | integration | FUL-FR-10 | Ops manual assign | UNFULFILLED, cook E now has capacity | POST assign E | CONFIRMED with E; audit row; decided_by=ops |
| FUL-T-28 **P0** | negative | FUL-FR-10, §8 | Manual assign cannot bypass allergen filter | E menu contains seat allergen | POST assign E | 422 HARD_FILTER_FAILED [ALLERGEN]; no change |
| FUL-T-29 | negative | §9 | Manual assign to full cook | E full | POST assign | 409 CAPACITY_UNAVAILABLE |
| FUL-T-30 | integration | ADM-05 | Candidates endpoint | — | GET candidates | Eligible ranked list + filtered with reasons |
| FUL-T-31 **P0** | security | §10 | Non-ops access | Customer, cook, finance-only admin | Call /admin/fulfilment/* | 403 |
| FUL-T-32 | security | §10 | Customer reallocation view | Other customer's order | GET /orders/:id/reallocation | 404; own order shows no prices |
| FUL-T-33 | integration | FUL-05 | Notification content | Assigned | Inspect inbox | Customer: new cook name + lateSkipUntil; original cook: count only; replacement cook: dietary summary, no addresses |
| FUL-T-34 | negative | §8 | Validation | — | reallocate with bad date / orderIds of other cook / reason "" | 400 VALIDATION_ERROR |
| FUL-T-35 | performance | NFR-06 | 100 orders, 100 candidate cooks | — | Reallocate | Completes < 10 s; ≤ 1 rankCooks call per order |
