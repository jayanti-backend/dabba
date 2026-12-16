# Orders — Test Cases
Spec: `docs/specs/orders.md`. Clock injected; PGlite. **P0** = mandatory automated.

| ID | Type | Requirement/AC | Scenario | Preconditions | Steps | Expected |
|---|---|---|---|---|---|---|
| ORD-T-01 **P0** | integration | ORD-AC-1 | Generate one order per seat per working day | 2 subs (1 + 2 seats) SCHEDULED for D; now ≥ Cutoff(D) | generateOrders(D) | 3 orders CONFIRMED; seat_days ORDERED; capacity_cook_id set; allocated unchanged |
| ORD-T-02 **P0** | integration | ORD-AC-1, ADR-09 | Idempotent rerun | After T-01 | generateOrders(D) again; also concurrent 2× | Still 3 orders; one run row; same summary |
| ORD-T-03 **P0** | edge | ORD-FR-1 | Crash recovery | Fail injected after 1st batch | Rerun | Remaining seat-days generated; no duplicates; SCHEDULED orders validated |
| ORD-T-04 | negative | ORD-BR-1 | Before cutoff / non-working day | now < Cutoff(D); D=holiday | Admin trigger | 409 CUTOFF_NOT_REACHED; 422 NOT_WORKING_DAY |
| ORD-T-05 | edge | ORD-BR-2 | Skipped/paused seat-days excluded | 1 SKIPPED, 1 PAUSED, 1 SCHEDULED | Generate | 1 order |
| ORD-T-06 **P0** | edge | §11 | Skip races with generation | Seat-day SCHEDULED | Skip and generate concurrently | Either order SKIPPED with capacity released once, or no order and seat-day SKIPPED; allocated decremented exactly 1 |
| ORD-T-07 **P0** | integration | ORD-AC-2 | Cook unavailable at generation | Cook marked unavailable D | Generate | Orders REALLOCATING; `fulfilment.requestReallocation` once with all ids |
| ORD-T-08 **P0** | integration | ORD-BR-4 | Menu incompatible with seat allergen | Seat peanut; cook's D menu has peanut | Generate | That order REALLOCATING (trigger MENU_INCOMPATIBLE); others CONFIRMED |
| ORD-T-09 | unit | ORD-BR-3 | Snapshot prices & prefs | Period price 8000, trial seat | Generate | billed=cook_price=8000; funding matches seat; diet/allergens/notes copied |
| ORD-T-10 **P0** | unit | §3.1 | State machine: all allowed transitions | Order per from-state | Call transition for each allowed pair | Succeeds; order_events row with from/to/actor |
| ORD-T-11 **P0** | negative | §3.1, ORD-AC-7 | Disallowed transitions | — | CONFIRMED→READY, DELIVERED→CANCELLED, SKIPPED→CONFIRMED, UNFULFILLED→DELIVERED | 409 INVALID_TRANSITION; no change |
| ORD-T-12 **P0** | integration | ORD-AC-3, FIN-03 | Delivered charges exactly once | Order PICKED_UP | transition DELIVERED | `ledger.chargeDeliveredMeal` called with key `charge:order:{id}`, billed/cook prices, funding; `charge_txn_id` set; `order.delivered` emitted |
| ORD-T-13 **P0** | edge | §11 | Delivered replay (offline sync twice) | DELIVERED | transition DELIVERED again | INVALID_TRANSITION/no-op; ledger has 1 txn |
| ORD-T-14 **P0** | integration | ORD-AC-4, ADR-05 | No charge for non-delivered terminals | Orders end SKIPPED, UNFULFILLED, DELIVERY_FAILED, CANCELLED | Query ledger | Zero charge txns for those orders; prepaid unchanged |
| ORD-T-15 **P0** | negative | ORD-FR-7 | Ledger failure rolls back | Ledger mock throws | transition DELIVERED | 500 CHARGE_FAILED; order still PICKED_UP |
| ORD-T-16 | integration | ORD-BR-5 | Capacity release on skip/cancel/unfulfilled | CONFIRMED orders | Skip one, ops cancel one, unfulfil one | allocated −3; capacity_cook_id NULL |
| ORD-T-17 | integration | ORD-BR-5 | No release when cancelled after PREPARING | PREPARING | Ops cancel | CANCELLED; allocated unchanged |
| ORD-T-18 **P0** | edge | ORD-BR-5 | Release exactly once under concurrent skip + cancel | CONFIRMED | Customer skip ‖ ops cancel | One succeeds, other INVALID_TRANSITION; allocated −1 only |
| ORD-T-19 | integration | ORD-FR-4 | Address override after generation, pre-cutoff (early-generated order) | Order SCHEDULED from early generation | applySeatDayChange(address) | order.address_id updated; changed_at bumped |
| ORD-T-20 **P0** | integration | ORD-BR-7 | Allergen added after confirm → reallocation | CONFIRMED; cook menu has sesame | Seat adds sesame | Order REALLOCATING; snapshot has sesame |
| ORD-T-21 | integration | ORD-BR-7 | Allergen added during prep | PREPARING | Seat adds allergen | Critical alert ALLERGEN_CHANGE_AFTER_PREP; cook notified; status unchanged |
| ORD-T-22 **P0** | integration | ORD-AC-5, COK-07 | Change visibility | Cook POST board-viewed at T | Skip at T+1; replacement order arrives | Both rows `changedSinceViewed=true`; ORDER_CHANGED notify; unchanged rows false |
| ORD-T-23 | integration | ORD-FR-5 | Board totals & provisional view | D+2 seat-days only | GET /cook/orders?date=D+2 | `provisional=true`, counts by diet & allergen |
| ORD-T-24 **P0** | security | ORD-AC-8, NFR-03 | Board has no PII | — | GET board | No address, phone, surname, payer id in payload |
| ORD-T-25 **P0** | security | ORD-AC-6 | Cook IDOR | Cook A, order of cook B | GET/POST status on B's order; board for B | 404; no mutation |
| ORD-T-26 | integration | COK-08 | Prep flow | CONFIRMED today | PREPARING → READY → handed-over | timestamps set; READY before PREPARING → 409 |
| ORD-T-27 | negative | ORD-BR-11 | Prep status for tomorrow | CONFIRMED D+1 | POST PREPARING | 409 NOT_TODAY |
| ORD-T-28 | integration | COK-08 | Bulk prep | 10 CONFIRMED, 1 SKIPPED | Bulk PREPARING | 10 updated, 1 in failed[] with INVALID_TRANSITION |
| ORD-T-29 | negative | §8 | Stale version | Version 2 in DB | POST status with version 1 | 409 VERSION_CONFLICT |
| ORD-T-30 | security | §10 | Member sees own seat orders only | Member of seat A | GET /orders | Only seat A orders; payer sees all seats |
| ORD-T-31 | security | §10 | Customer cannot call cook/admin endpoints | Customer JWT | POST /cook/orders/:id/status; /admin/orders/:id/cancel | 403 |
| ORD-T-32 | integration | ADM-07 | Ops cancel audited | — | Cancel with reason | audit_log row before/after in same tx; reason <3 chars → 400 |
| ORD-T-33 | integration | Q7 | Trial order charge funding | Trial order delivered | — | chargeDeliveredMeal funding='trial' |
| ORD-T-34 | integration | ORD-FR-2 | Early generation scoped to a cook | Cooks A,B on D+3 | generateOrders(D+3,{cookId:A}) | Only A's orders; later full run creates only B's |
| ORD-T-35 | unit | Q12 | Generation uses IST date boundaries | Clock 18:31 UTC D-1 (00:01 IST D) | Generation for D | Correct D used, not UTC date |
| ORD-T-36 | performance | NFR-06 | Generation scale | 2,000 subs × 1.5 seats, 100 cooks | generateOrders(D) | < 30 s on PGlite; no capacity drift |
