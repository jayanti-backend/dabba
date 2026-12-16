# Support — Test Cases
Spec: `docs/specs/support.md`. Default fixtures: order O DELIVERED, customerPrice 12000, cook K, seat user M, payer C (Q13); pickup slot 10:30–11:30, promised window 12:00–13:30 IST (Q12); `sla.late_minutes=30`, `attribution.grace_minutes=10`, `compensation.charge_party=true`; Q8 pct defaults; ledger + delivery stubbed at service boundary for unit tests, real ledger for integration. **P0** = mandatory automated.

| ID | Type | Requirement/AC | Scenario | Preconditions | Steps | Expected |
|----|------|----------------|----------|---------------|-------|----------|
| SUP-T-01 | integration | FR-1, AC-1 | Seat user rates delivered order | O DELIVERED | M POST rating 4 | 201; row stored; event `rating.created` |
| SUP-T-02 **P0** | negative | BR-1, AC-1 | Rate twice | T-01 done | M rates again (also 2 concurrent requests on fresh order) | ALREADY_RATED 409; exactly one row |
| SUP-T-03 **P0** | negative | BR-1 | Rate non-delivered order | O in SKIPPED / UNFULFILLED / PICKED_UP | rate | ORDER_NOT_DELIVERED 409 |
| SUP-T-04 **P0** | security | §10 | Non-seat user rates (payer, other customer, cook) | — | C, D, K try rating O | 404 (C payer cannot rate member's meal; D/K forbidden) |
| SUP-T-05 | negative | §8 | Invalid stars / comment | — | stars 0, 6, 3.5, "5"; comment 501 chars; `<script>` comment | 400 VALIDATION_ERROR; script stored escaped on output |
| SUP-T-06 | edge | SQ-1 | Rating window | delivered 8 days ago | rate | RATING_WINDOW_CLOSED 422 |
| SUP-T-07 | unit | FR-2, AC-2 | Bayesian stats | ratings 5,5,3; C=4.0, m=10 | getCookRatingStats | count 3, avg 4.333, bayesian 4.0769 |
| SUP-T-08 | unit | FR-2 | New cook with zero ratings / policy prior changed | none; then m=20 | stats | bayesian = C (4.0); new prior applied |
| SUP-T-09 | integration | FR-3 | File complaint on own order | O DELIVERED | M POST complaint `late` with 2 evidence refs | 201; status set; evidence rows; attribution v1 source=system |
| SUP-T-10 **P0** | security | §10 | IDOR on complaints | complaint by M | D GET/POST evidence on it; K GET via customer route | 404 |
| SUP-T-11 | negative | FR-3 | Duplicate (order,type) incl. concurrent | open `late` on O | file `late` again ×2 parallel | DUPLICATE_COMPLAINT; one row |
| SUP-T-12 | negative | BR-3 | Window closed / disallowed status | delivered 25 h ago; order SKIPPED | file | COMPLAINT_WINDOW_CLOSED; COMPLAINT_NOT_ALLOWED |
| SUP-T-13 | negative | §8 | Evidence validation | — | 6 evidence items; photo_ref `http://evil` ; add evidence to RESOLVED complaint | EVIDENCE_LIMIT / VALIDATION_ERROR / COMPLAINT_CLOSED |
| SUP-T-14 **P0** | unit | §3 algo, AC-3 | Late — rider | ready 11:20, picked 11:55, delivered 14:10 | attribute | rider, substantiated, rule `PICKUP_OR_TRANSIT_LATE`, riderLateBy 25 |
| SUP-T-15 **P0** | unit | §3 algo, AC-4 | Late — kitchen | ready 11:50, picked 11:55, delivered 14:05 | attribute | kitchen, `READY_LATE`, kitchenLateBy 20 |
| SUP-T-16 | unit | §3 algo, AC-5 | Not late | delivered 13:55 (≤ 13:30+30) | attribute | undetermined, substantiated=false, `NOT_LATE` |
| SUP-T-17 | unit | §3 algo | Both late | ready 11:50, picked 12:30, delivered 14:30 | attribute | undetermined, `BOTH_LATE`, substantiated |
| SUP-T-18 | unit | §3 algo | Picked on time, transit late | ready 11:00, picked 11:30, delivered 14:15 | attribute | rider (transit) |
| SUP-T-19 | edge | §3 algo | Grace boundaries | ready exactly 11:40; delivered exactly 14:00 | attribute | ready not late (≤ g); delivered exactly at threshold → NOT_LATE |
| SUP-T-20 | edge | §3 algo | Within grace both, still late | ready 11:35, picked 11:44, delivered 14:20 | attribute | undetermined `WITHIN_GRACE` |
| SUP-T-21 | edge | §3 algo | Missing timestamps | readyAt null | attribute | undetermined `MISSING_TIMESTAMPS`, substantiated; no exception |
| SUP-T-22 | unit | §3 algo | Short-notice reallocation | reallocatedAt 09:00 same day, ready late | attribute | platform `SHORT_NOTICE_REALLOCATION` |
| SUP-T-23 | unit | §3 algo | Missing — rider reported at pickup | pickupReport missing | attribute `missing` | kitchen |
| SUP-T-24 | unit | §3 algo | Missing — picked not delivered / delivered with OTP proof / customer unavailable | three timelines | attribute | rider; undetermined `PROOF_CONFLICT` not substantiated; customer |
| SUP-T-25 | unit | §3 algo | Wrong item with / without pickup report | — | attribute | kitchen `RIDER_REPORTED_INCORRECT`; undetermined `NO_PICKUP_EVIDENCE` |
| SUP-T-26 | unit | §3 algo | Explanation completeness | any late case | attribute | explanation has ruleCode, all facts, policy versions; customer view omits rider/cook identity |
| SUP-T-27 **P0** | integration | BR-4, BR-7, AC-3 | Rider-fault compensation ledger effect | T-14 timeline | file `late` | payer C credit −3000 (25%); `platform:rider_fault_expense` +3000; no cook entry |
| SUP-T-28 **P0** | integration | BR-7, AC-4 | Kitchen-fault charged to cook payable | T-15 timeline | file `late` | `cook:K:payable` +3000; credit to C (payer, not M) |
| SUP-T-29 | integration | BR-4 | Missing → 100%, wrong → 50% | kitchen-attributed | file missing (O1), wrong_item (O2) | credits 12000 and 6000 |
| SUP-T-30 | unit | BR-7 | `charge_party=false` | policy false; kitchen fault | file | cost to `platform:compensation_expense` |
| SUP-T-31 **P0** | integration | BR-8, AC-5 | Not substantiated → no money | T-16 timeline | file late | no ledger txn; status UNDER_REVIEW; alert `complaint_review` |
| SUP-T-32 | unit | BR-4 | quality/other and missing on DELIVERY_FAILED | policies 0 (SQ-3/4) | file | compensation 0; no txn; UNDER_REVIEW |
| SUP-T-33 **P0** | integration | BR-9, AC-8 | Idempotent compensation | — | crash after ledger post before row insert (fault injection), retry; also call compensation twice | one ledger txn (`comp:{id}`), one compensation row |
| SUP-T-34 | integration | BR-10 | Stacking cap | late (25%) paid on O | file missing on O (kitchen) | additional credit 9000 only; total 12000 |
| SUP-T-35 **P0** | integration | FR-8, AC-6 | Allergen breach | O with peanut allergy seat | file allergen_breach | critical alert `allergen_breach` raised in same request; 12000 credit to compensation_expense; status UNDER_REVIEW; cannot auto-resolve |
| SUP-T-36 **P0** | integration | FR-7, AC-7 | Override undetermined → kitchen after posting | T-35 state | ops overrides kitchen, reason | `moveCost` platform → cook K 12000; attribution v2 ops_override; audit_log before/after; customer credit unchanged |
| SUP-T-37 | integration | FR-7 | Override when not yet posted | not-substantiated late | ops overrides rider, substantiated=true | compensation posted now to rider_fault_expense |
| SUP-T-38 | integration | BR-12 | Override to customer after posting | credit unused / credit already spent | override customer | reversal posted / COMPENSATION_CONSUMED 409, nothing changed |
| SUP-T-39 **P0** | security | BR-11, §10 | Override authz + reason | — | customer, cook, admin:finance, admin:ops without reason, admin:ops valid | 403, 403, 403, 400, 200 |
| SUP-T-40 | integration | §11 | Repeated override is idempotent per version | — | same override posted twice / concurrently | versions 2 and 3 (or 409 on lock); cost moved once per actual party change; ledger Σ correct |
| SUP-T-41 | integration | FR-4 | Status workflow | complaint UNDER_REVIEW | resolve; resolve again; reject resolved; reject with compensation posted | RESOLVED + event; INVALID_TRANSITION; INVALID_TRANSITION; COMPENSATION_POSTED |
| SUP-T-42 | edge | §11 | Reallocated order kitchen fault | original K1, replacement K2 delivered | kitchen-attributed complaint | `cook:K2:payable` debited, K1 untouched |
| SUP-T-43 **P0** | security | FR-9, NFR-03 | Cook view has no PII | complaint on K's order | K GET /cook/complaints | no name/phone/address/description; other cooks' complaints absent |
| SUP-T-44 | edge | §9 | Delivery timeline unavailable | delivery service throws | file | 201 complaint OPEN; TIMELINE_UNAVAILABLE logged; retry job attributes later; no compensation yet |
| SUP-T-45 | edge | §11 | Policy changed after service date | late_pct 25 → 40 changed today | file complaint for yesterday | 25% used; policy_snapshot stored |
| SUP-T-46 | performance | NFR-06 | Bulk rating stats for discovery | 100 cooks × 2,000 ratings | getCookRatingStatsBulk | single query < 200 ms |
