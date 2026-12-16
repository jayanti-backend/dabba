# Capacity — Test Cases
Spec: `docs/specs/capacity.md`. **P0** = mandatory automated test. Clock injected (Asia/Kolkata), today = 2027-01-04. Cook K verified, `default_max_meals = 10`, unless stated. Concurrency cases (marked PG) MUST run on Postgres 16 with ≥ N connections (PGlite is single-connection, §11); assertions always include `allocated = Σ held qty`.

| ID | Type | Requirement/AC | Scenario | Preconditions | Steps | Expected |
|----|------|----------------|----------|---------------|-------|----------|
| CAP-T-01 **P0** | integration | CAP-FR-2 | Reserve materialises row | No row for D | `reserve({K, D, qty:2, subscription_seat, r1})` | row created max 10, allocated 2; reservation `held` |
| CAP-T-02 **P0** | performance | CAP-AC-1, CAP-BR-1 | Last slot, 50 parallel (PG) | max 10, allocated 9 | 50 concurrent `reserve(qty=1)` distinct refs, separate connections | exactly 1 success; 49 CAPACITY_EXHAUSTED; allocated 10; 10 held rows |
| CAP-T-03 **P0** | performance | CAP-AC-2 | N parallel vs max (PG) | max 5, allocated 0 | 20 concurrent reserves qty 1 | exactly 5 succeed; allocated = Σ held = 5 |
| CAP-T-04 **P0** | performance | CAP-BR-1 | Mixed qty parallel (PG) | max 10, allocated 0 | 30 concurrent reserves with random qty 1–4 | Σ successful qty ≤ 10; allocated = Σ held; no CHECK leak to callers (mapped to CAPACITY_EXHAUSTED) |
| CAP-T-05 **P0** | security | CAP-AC-3 | DB CHECK defence | Row max 10 | Direct SQL `UPDATE … SET allocated = 11` | 23514 CHECK violation |
| CAP-T-06 | negative | CAP-BR-1 | qty larger than remaining | max 10, allocated 8 | reserve qty 3 | CAPACITY_EXHAUSTED; allocated 8; no held row for ref |
| CAP-T-07 **P0** | integration | CAP-AC-5, CAP-BR-6 | Reserve replay idempotent | r1 held on D qty 2 | replay identical reserve | same reservation id; allocated unchanged |
| CAP-T-08 | negative | CAP-BR-6 | Same ref, different qty/cook | r1 held qty 2 on K | reserve r1/D qty 3; reserve r1/D on cook J | RESERVATION_CONFLICT both; allocations unchanged |
| CAP-T-09 **P0** | performance | CAP-BR-6 | Concurrent replay of same ref (PG) | Free capacity | 10 parallel reserves same ref/date/qty | one held row; allocated += qty once; all return same id |
| CAP-T-10 **P0** | integration | CAP-AC-6, CAP-FR-4 | Release idempotent | r1 held qty 2, allocated 5 | `release` twice | first `released:true`, allocated 3; second `released:false`, allocated 3 |
| CAP-T-11 **P0** | performance | CAP-FR-4 | Concurrent double release (PG) | r1 held qty 2, allocated 5 | 10 parallel releases for r1/D | exactly one `released:true`; allocated 3; never < 0 |
| CAP-T-12 | integration | CAP-BR-6 | Re-reserve after release | r1 released on D | reserve r1/D | new held row (partial unique index allows); allocated incremented |
| CAP-T-13 | negative | CAP-BR-5 | Release past date | r1 held for yesterday | release | DATE_IN_PAST (or no-op per spec); row/allocated unchanged |
| CAP-T-14 | integration | CAP-FR-4 | releaseRange | r1 held on D1..D5 | `releaseRange(from D3)` | releasedDates [D3,D4,D5]; D1,D2 still held |
| CAP-T-15 **P0** | negative | CAP-AC-4, CAP-FR-5 | Override below allocated | allocated 8 | PUT /cooks/me/capacity/D `{maxMeals:7}` | 409 CAPACITY_BELOW_ALLOCATED `{allocated:8}`; max unchanged |
| CAP-T-16 **P0** | performance | CAP-FR-5, CAP-BR-1 | Reserve vs lower-max race (PG) | max 10, allocated 8 | concurrently: reserve qty 2 AND setOverride 8; repeat 200× | each run ends in one of: (reserve ok, override 409) or (override ok, reserve EXHAUSTED); never allocated > max |
| CAP-T-17 | edge | §11 | Override 0 | allocated 0; another date allocated 1 | override 0 on each | 200; 409 CAPACITY_BELOW_ALLOCATED |
| CAP-T-18 | integration | CAP-BR-3 | Clear override | Override 15, allocated 9, default 10 | DELETE /cooks/me/capacity/D | max 10, is_override false; with allocated 12 → 409 |
| CAP-T-19 **P0** | negative | CAP-BR-3, §11 | Default lowered below a future allocation | default 20; D allocated 18 (non-override) | PUT default 15 | 409 `dates:[{D,18}]`; no row changed (whole change rejected) |
| CAP-T-20 | integration | CAP-BR-3 | Default change skips overrides | D override 30 allocated 25; E materialised | PUT default 12 | E max 12; D unchanged 30 |
| CAP-T-21 | negative | CAP-BR-4 | Reserve preconditions | — | date yesterday; cook pending; cook without settings | DATE_IN_PAST; COOK_NOT_ACTIVE; CAPACITY_NOT_CONFIGURED |
| CAP-T-22 **P0** | integration | CAP-AC-7, CAP-FR-3 | reserveMany all-or-nothing | 20 dates; D5, D9 full | `reserveMany` | CAPACITY_EXHAUSTED `failures:[{D5},{D9}]`; zero held rows; allocations unchanged on all dates |
| CAP-T-23 | integration | CAP-FR-3 | reserveMany onBlocked skip | D3 blocked | `reserveMany(onBlocked:'skip')`; then `'fail'` | skip: reserved 19, skippedBlocked [D3]; fail: COOK_UNAVAILABLE in failures |
| CAP-T-24 | negative | §8 | reserveMany input validation | — | 63 dates; duplicate dates; qty 21; refId not uuid | VALIDATION_FAILED each |
| CAP-T-25 **P0** | integration | CAP-AC-8, CAP-FR-6 | Block / unblock by unavailability | — | `onUnavailabilityDeclared(D)` → reserve D; cancel → reserve D | COOK_UNAVAILABLE; then success |
| CAP-T-26 | integration | CAP-BR-9, CAP-BR-5 | Blocking keeps reservations | r1 held on D | block D; release r1/D | reservation still held after block; release succeeds on blocked date |
| CAP-T-27 | integration | CAP-FR-6 | Suspension blocks future | Suspend K | reserve tomorrow (materialised) and +30 days (unmaterialised) | COOK_UNAVAILABLE / COOK_NOT_ACTIVE; reinstate → both succeed |
| CAP-T-28 **P0** | integration | CAP-AC-9, CAP-BR-8 | Savepoint keeps caller tx usable | Cook B full on D, C free | in one tx: reserve B (fails), reserve C, commit | C reserved and committed; B unchanged |
| CAP-T-29 **P0** | integration | §6 reallocation | Reallocation reserve B + release A | Order o1 held on A/D | tx: reserve B/D ref order o1 → release original ref reason `reallocated` | B allocated +1, A −1; original row `released`, reason reallocated |
| CAP-T-30 **P0** | performance | §11, CAP-BR-7 | Reallocation vs new subscription on last slot (PG) | B max 10 allocated 9 | concurrently: fulfilment reallocation to B/D and `reserveMany` subscription incl. D | exactly one wins; loser CAPACITY_EXHAUSTED (fulfilment then tries next candidate; subscription reserves nothing); allocated 10 |
| CAP-T-31 | performance | CAP-BR-7 | Deadlock-free multi-cook (PG) | Cooks A, B | 50 parallel tx pairs: reserve A then B vs reserve B then A (multi-date) | no unhandled 40P01; retries ≤ 3 then SERIALIZATION_RETRY_EXHAUSTED 503 if exceeded |
| CAP-T-32 **P0** | integration | CAP-AC-10, CAP-FR-8 | Integrity drift alert | Tamper allocated via SQL to differ from Σ held | run daily job / `verifyIntegrity` | drift row returned; critical alert `capacity.integrity_drift` |
| CAP-T-33 | integration | CAP-FR-7 | Headroom with virtual rows | D1 materialised (allocated 4), D2 not | `getHeadroom([K],[D1,D2])` | D1 remaining 6; D2 virtual max 10 remaining 10 |
| CAP-T-34 | integration | §7 | capacity.full event | max 10 allocated 9 | reserve qty 1 | event `capacity.full` emitted once |
| CAP-T-35 | security | CAP-BR-2, §10 | Ops cannot change capacity | Admin token | PUT /cooks/me/capacity/default; GET /admin/capacity | 403; 200 read with utilisationPct |
| CAP-T-36 | security | §5 | No HTTP reserve path | Any token | probe POST /capacity/reserve, /cooks/me/capacity/reserve | 404 (route absent) |
| CAP-T-37 | negative | §8 | Cook capacity input bounds | — | default 201; override −1; override 121 days ahead; range > 62 days | 400 VALIDATION_FAILED each |

Total: 37 cases, 18 P0 (concurrency-heavy module; P0 set includes every invariant and race case).
