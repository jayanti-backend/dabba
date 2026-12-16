# Containers — Test Cases
Spec: `docs/specs/containers.md`. Clock injected; policy `container.missing_after_days = 3` unless stated. **P0** = mandatory automated.

| ID | Type | Requirement/AC | Scenario | Preconditions | Steps | Expected |
|----|------|----------------|----------|---------------|-------|----------|
| CON-T-01 | **P0** unit | CON-BR-2 | Holder deltas per kind | — | table-driven: each kind → expected customer/rider delta | matches CON-BR-2 exactly |
| CON-T-02 | **P0** integration | CON-AC-1 | Dispatch on pickup | delivery pickup with containersCount 2 | sync pickup | movement `dispatched_from_kitchen` q=2, cook_id = order cook, rider holding +2 |
| CON-T-03 | **P0** integration | CON-AC-2 | Deliver + collect | rider holds 2 | sync delivered {containersDelivered:2, containersCollected:1} | customer holding +1 net; rider holding 1; two movements share `source_action_id` with different kinds |
| CON-T-04 | integration | CON-FR-1 | Return to kitchen | rider holds 3 for cook A | sync containers_returned_to_kitchen {cookId:A, count:3} | movement q=3; rider holding 0 |
| CON-T-05 | **P0** integration | CON-AC-3 | Replay safety | CON-T-03 applied | resend same batch | `replay:true`; holdings unchanged; count of rows unchanged |
| CON-T-06 | integration | CON-BR-3 | Rider negative accepted | rider holding 0 (return synced before dispatch) | sync containers_returned_to_kitchen count 2 | recorded with flag `rider_negative`; info alert; later dispatch brings balance to 0 |
| CON-T-07 | edge | §9 | Customer over-return during delivery | customer holds 1 | delivered with containersCollected 3 | delivery action applied; movement q capped to 1, flag `over_return`; info alert |
| CON-T-08 | **P0** negative | CON-BR-3 | Admin write-off beyond holding | customer holds 1 | POST write-off quantity 2 | 409 HOLDING_NEGATIVE; no row |
| CON-T-09 | negative | §8 | Adjustment without reason / quantity 0 / 51 | admin ops | POST each | 400 VALIDATION_FAILED |
| CON-T-10 | integration | CON-FR-2 | Adjustment correcting a movement | movement M wrong | POST adjustment −1 holder rider correctsId M reason | 201; audit_log row same tx; M unchanged |
| CON-T-11 | negative | §8 | correctsId of another cook | M cook A | adjustment cookId B correctsId M | 400 VALIDATION_FAILED |
| CON-T-12 | **P0** security | CON-AC-7 | Immutability trigger | movement exists | raw SQL UPDATE / DELETE | both raise exception |
| CON-T-13 | integration | CON-BR-8 | Admin idempotency | — | POST same idempotencyKey twice same body; then different body | 201 then 200 same movement; different body ⇒ 409 IDEMPOTENCY_CONFLICT |
| CON-T-14 | **P0** integration | CON-AC-4 | Missing detection opens case | delivered 1 box at D−4 10:00, now D 06:00 | detectMissing(D) | 1 open case (missing_count 1, oldest D−4); alert `missing_containers` warning dedupe `containers:{cust}:{cook}`; customer reminder notification |
| CON-T-15 | **P0** edge | CON-BR-4 | Boundary: exactly at threshold | delivered at now − 3d + 1 min | detectMissing | no case |
| CON-T-16 | **P0** unit | CON-BR-4 | FIFO aging | deliveries 2 @D−5, 1 @D−1; return 2 @D−2 | compute missing | missing 0 (returns consume oldest); with return 1 ⇒ missing 1 |
| CON-T-17 | integration | CON-BR-5 | One open case per pair, count updated | open case count 1 | another old box ages; rerun | same case, count 2; alert occurrences +1 |
| CON-T-18 | **P0** integration | CON-AC-5 | Auto-resolve on return | open case | sync return of all boxes; rerun detect | case `resolved`; alert resolved |
| CON-T-19 | integration | CON-BR-4 | Escalate severity | box age ≥ 6 days | detectMissing | alert severity `critical` |
| CON-T-20 | integration | CON-AC-6 | Policy change honored | policy version set to 5 days | detectMissing for 4-day-old box | no case; uses `policy.get` at run time |
| CON-T-21 | integration | CON-BR-5 | Idempotent job rerun | case exists, nothing changed | detectMissing(D) twice | no new case; no new reminder; alert occurrences unchanged |
| CON-T-22 | integration | CON-AC-8 | Ops write-off resolves case | open case count 2 | POST /missing/:id/resolve {write_off, note} | 2 `written_off` movements (holder customer); case `written_off`; audited; no ledger call |
| CON-T-23 | negative | §9 | Resolve non-open case | case resolved | POST resolve | 409 CASE_NOT_OPEN |
| CON-T-24 | **P0** security | §10 | Customer sees only own holdings | C1, C2 holdings | C1 GET /customer/containers | only C1 rows |
| CON-T-25 | security | §10, NFR-03 | Cook view PII | cook A | GET /cook/containers | customers shown by first name only; no address/phone; other cooks' boxes absent |
| CON-T-26 | security | §10 | Non-ops access | admin finance-only; rider; cook | GET /admin/containers/missing; POST movements | 403 FORBIDDEN |
| CON-T-27 | edge | §11 | Replacement cook boxes | order fulfilled by replacement cook B | pickup + deliver | movements cook_id = B |
| CON-T-28 | integration | CON-FR-5 | Dashboard summary | 2 open cases (3 boxes) | missingSummary() | `{openCases:2, missingBoxes:3}` |
| CON-T-29 | performance | NFR-06 | Detection at scale | 2,000 customers × 30 days movements | detectMissing | completes < 5 s on PGlite; uses ix_cm_customer |
