# Delivery — Test Cases
Spec: `docs/specs/delivery.md`. Clock injected (ADR-12); route date D = today IST unless stated. Sync calls use `deviceNow = serverNow` unless stated. **P0** = mandatory automated.

| ID | Type | Requirement/AC | Scenario | Preconditions | Steps | Expected |
|----|------|----------------|----------|---------------|-------|----------|
| DEL-T-01 | integration | DEL-FR-1 | Rider registration | user role rider, no rider row | POST /rider/profile valid body | 201, status `pending`; repeat ⇒ 409 RIDER_EXISTS |
| DEL-T-02 | security | DEL-FR-1 | Pending rider blocked from routes/sync | rider `pending` | GET /rider/routes/D; POST /rider/sync | 403 RIDER_NOT_ACTIVE both |
| DEL-T-03 | integration | DEL-FR-1 | Ops activates rider, audited | admin ops | POST /admin/riders/:id/status active | 200; `audit_log` row with before/after in same tx |
| DEL-T-04 | negative | DEL-FR-2 | Availability for past date | rider active | PUT /rider/availability/D-1 | 422 DATE_IN_PAST |
| DEL-T-05 | negative | DEL-FR-2 | Unavailable while route in progress | route D `in_progress` | PUT availability D `{available:false}` | 409 ROUTE_IN_PROGRESS |
| DEL-T-06 | integration | DEL-FR-2, §7 | Unavailable with planned route | route D `planned` | PUT availability false | 200; alert `rider_unavailable` dedupe `rider:{id}:{D}` |
| DEL-T-07 | negative | DEL-BR-3 | Route for unavailable rider | no availability row for D | POST /admin/routes | 409 RIDER_UNAVAILABLE |
| DEL-T-08 | integration | DEL-FR-3, DEL-AC-10 | Assign orders, version bump | route v1, orders READY/CONFIRMED | POST assignments [o1,o2] | assigned both; route.version=2 (one bump per request); pickup windows & promised window snapshotted |
| DEL-T-09 | negative | DEL-BR-3 | Assign ineligible orders | o3 SKIPPED, o4 date D+1 | POST assignments [o3,o4] | 200 `failed: [{o3, ORDER_NOT_ASSIGNABLE},{o4, ORDER_NOT_ASSIGNABLE}]` |
| DEL-T-10 | **P0** integration | DEL-AC-11 | Order active on two routes impossible | o1 on route A | POST route B assignments [o1] | failed ORDER_ALREADY_ASSIGNED; partial unique index holds |
| DEL-T-11 | **P0** integration (concurrency) | DEL-BR-3 | Parallel assign same order to two routes | o1 unassigned | 2 concurrent POSTs | exactly one assigned, other ORDER_ALREADY_ASSIGNED |
| DEL-T-12 | integration | DEL-FR-3 | Move assignment | o1 `assigned` on A | POST move → B | old row `removed/reassigned`, new row on B; both route versions bumped; OTP unchanged |
| DEL-T-13 | negative | DEL-FR-3 | Move after pickup | o1 `picked_up` | POST move | 409 ALREADY_PICKED_UP |
| DEL-T-14 | negative | §5 | Sequence not a permutation | 3 drops | PUT sequence with 2 ids | 422 SEQUENCE_MISMATCH |
| DEL-T-15 | integration | DEL-FR-4 | Snapshot groups pickups by kitchen | 3 orders: 2 from cook A, 1 from B | GET /rider/routes/D | 2 pickup stops; A lists 2 orders; 3 drops with proofType/promised window |
| DEL-T-16 | **P0** security | DEL-BR-1, DEL-AC-6 | Route only on route date | route on D+1 | GET /rider/routes/D+1 (and D-1) | 403 ROUTE_DATE_NOT_ACTIVE; no address in body |
| DEL-T-17 | **P0** security | DEL-BR-1/2, NFR-03 | No PII beyond scope | route with o1; o9 assigned to other rider | GET snapshot | o9 absent; drops have no phone, surname, allergy text, payment fields; `expiresAt` = D 23:59:59 IST |
| DEL-T-18 | integration | DEL-AC-10 | ETag caching | snapshot v3 | GET If-None-Match "v3"; then unassign; GET again | 304; then 200 v4 without removed order |
| DEL-T-19 | **P0** integration | DEL-AC-1 | Pickup applied | o1 READY, assigned R | sync pickup_confirmed {containersCount:2} | applied; order PICKED_UP; assignment picked_at/occurred/received set; containers movement `dispatched_from_kitchen` count 2 |
| DEL-T-20 | integration | DEL-BR-7 | Pickup before READY, infer on | o1 PREPARING; policy pickup_infers_ready=true | sync pickup | applied; orders.transition called READY(inferred) then PICKED_UP; flag `ready_inferred` in timeline |
| DEL-T-21 | negative | DEL-BR-7 | Pickup before READY, infer off | policy false | sync pickup | conflict ORDER_NOT_READY; order unchanged |
| DEL-T-22 | integration | DEL-FR-5 | Package missing | o1 READY | sync package_issue {kind:missing, picked:false} | applied; package_issues row; assignment stays `assigned`; alert `delivery_exception` critical dedupe `pkg:o1` |
| DEL-T-23 | integration | DEL-FR-5 | Incorrect package but picked | o1 READY | package_issue {incorrect, picked:true} | applied; issue row + order PICKED_UP |
| DEL-T-24 | **P0** integration | DEL-FR-7 | Deliver with correct OTP | o1 PICKED_UP, OTP 4821 | sync delivered {otp:4821, containersDelivered:2, containersCollected:1} | applied; order DELIVERED; proof otp_verified=true; movements delivered_to_customer 2, returned_from_customer 1; customer notified |
| DEL-T-25 | **P0** negative | DEL-AC-8 | Wrong OTP | o1 PICKED_UP | delivered {otp:0000} | rejected OTP_INVALID; order PICKED_UP; failed_attempts+1; critical alert `proof:o1` |
| DEL-T-26 | **P0** integration | DEL-AC-7 | Reception-only handover | address reception_only | delivered {reception_handover, recipientName, photoRef}; then OTP proof on another such order | first applied, proof row has name+photoRef; second rejected PROOF_TYPE_MISMATCH |
| DEL-T-27 | integration | §5 | Proof photo upload | applied proof with photoRef P | PUT /rider/proof-photos/P twice; PUT unknown ref | 204, 204 (idempotent), `photo_uploaded_at` set; unknown ⇒ 404 PHOTO_NOT_REFERENCED |
| DEL-T-28 | negative | DEL-BR-8 | Deliver without pickup | o1 `assigned` | sync delivered | rejected INVALID_TRANSITION |
| DEL-T-29 | **P0** integration | DEL-AC-9 | Failed delivery reason codes | o1 PICKED_UP | delivery_failed {reason:other} no note; then {reason:office_closed} | 1st rejected VALIDATION_FAILED; 2nd applied, order DELIVERY_FAILED, alert `failed_delivery`, no ledger posting by delivery |
| DEL-T-30 | **P0** integration | DEL-AC-2 | Replay returns previous result | action A applied | resend identical batch | `duplicate REPLAY` with `original` = first result; no new rows in movements/orders transitions |
| DEL-T-31 | **P0** edge | DEL-BR-10 | Same action_id twice in one batch | — | batch [A, A] | results [applied, duplicate] |
| DEL-T-32 | **P0** security | DEL-BR-10 | action_id reused with different payload / other rider | A applied by R | R sends A with changed payload; rider S sends A | both rejected ACTION_ID_REUSED |
| DEL-T-33 | integration | DEL-BR-10 | New action, state already reached | o1 delivered via A | new action B delivered o1 (same rider) | duplicate ALREADY_APPLIED |
| DEL-T-34 | **P0** integration | DEL-AC-3 | Reassigned while offline | o1 moved R→S | R syncs pickup and delivered for o1 | both conflict ORDER_REASSIGNED; alert `sync_conflict`; S's assignment untouched |
| DEL-T-35 | **P0** integration | DEL-AC-4 | Cancelled while offline | o1 CANCELLED by ops | R syncs pickup | conflict ORDER_CANCELLED |
| DEL-T-36 | integration | DEL-BR-11 | Stale base_version but valid | instructions changed (version 2), R sends baseVersion 1 pickup | sync | applied (version mismatch alone not conflict) |
| DEL-T-37 | **P0** concurrency | §11 | Two devices: deliver vs fail | o1 PICKED_UP | parallel syncs delivered (dev1) / delivery_failed (dev2) | exactly one applied; other conflict ORDER_STATE_CHANGED; order in a single terminal state |
| DEL-T-38 | concurrency | §11 | Two devices, same action_id concurrently | — | parallel identical batches | one applied, other duplicate; 1 row in rider_sync_actions |
| DEL-T-39 | **P0** edge | DEL-AC-5 | Device clock 3 h behind | deviceNow = server−3h, occurredAt = deviceNow−5m | sync pickup | effective_at ≈ server−5m; picked_occurred_at = raw; skew_ms ≈ 10 800 000; flag `skew_corrected` |
| DEL-T-40 | edge | DEL-BR-12 | Occurred in future / before previous step | occurredAt > received_at (skew within tolerance); delivered occurredAt < picked_at | sync | `clamped_future` → effective = received_at; delivered clamped to picked_at, flag `clamped_past` |
| DEL-T-41 | negative | §8 | Absurd occurredAt | occurredAt = D−10 | sync | rejected OCCURRED_AT_INVALID |
| DEL-T-42 | edge | §11 | Late sync next day | actions from D sent at D+1 09:00 | sync | applied with effective times on D; delay alerts resolved |
| DEL-T-43 | **P0** security | §10 | Action on order not on rider's route (IDOR) | o9 belongs to S / random uuid | R syncs pickup o9 and random | both rejected NOT_ASSIGNED_TO_RIDER (identical body) |
| DEL-T-44 | negative | §5 | Batch envelope invalid / too large | — | 101 actions; missing deviceNow | 413 BATCH_TOO_LARGE; 400 VALIDATION_FAILED |
| DEL-T-45 | integration | DEL-BR-13, DEL-FR-11 | findDelayed | o1 assigned, now = pickup_end + 31m; o2 picked_up, now = promised_end + 31m | findDelayed(D, now) | o1 in pickups, o2 in deliveries; thresholds read from policy at call time |
| DEL-T-46 | security | §10 | Customer OTP IDOR | customer C2 | GET /customer/orders/{C1 order}/delivery-otp | 404 ORDER_NOT_FOUND |
| DEL-T-47 | performance | NFR-06 | Sync throughput | 50 riders × 30 actions | parallel sync | p95 < 500 ms per batch on PGlite; no deadlocks |
