# Discovery — Test Cases
Spec: `docs/specs/discovery.md`. **P0** = mandatory automated test. Clock injected (Asia/Kolkata); default ranking policy (Q20: weights `.35/.25/.2/.1/.1`, prior 4.0 × 10, reliability prior 0.95 × 10, proximity norm 10 km, boost 30 days / 20 ratings) unless stated. Fixtures: verified cooks serving pincode 411001 unless stated.

| ID | Type | Requirement/AC | Scenario | Preconditions | Steps | Expected |
|----|------|----------------|----------|---------------|-------|----------|
| DSC-T-01 **P0** | unit | DSC-AC-1, DSC-FR-5 | Reference scores | Cook A (n=50, Σr=210, 100/98, 2 km, 5/20, verified 200 d ago); Cook B (n=0, 0/0, 4 km, 10/10, verified 5 d ago) | `computeScore` each | A = 0.706401 ± 1e-6 (R .791667, L .977273, P .8, H .25, B 0); B = 0.820000 (R .75, L .95, P .6, H 1, B 1); B ranks first |
| DSC-T-02 **P0** | unit | DSC-BR-9, §3.2 R | Bayesian rating pulls small samples to prior | Cook X n=1 r=5; Cook Y n=100 avg 4.6 | computeScore R | X bayes = 4.0909 (R .7727) < Y bayes 4.5455 (R .8864); single 5★ does not outrank |
| DSC-T-03 | unit | DSC-BR-9 | Display rating raw vs ranking | n=3, ratings 5,5,4 | search | card `rating:{avg:4.7,count:3}`; breakdown uses Bayesian; n=0 → `avg:null`, shown "New" |
| DSC-T-04 **P0** | unit | DSC-FR-5, §3.2 B, Q20 | New-cook boost OR semantics | — | (verified 10 d, 50 ratings); (verified 100 d, 5 ratings); (verified 100 d, 25 ratings); verified exactly 30 d, 20 ratings | B = 1; 1; 0; 0 (boundary: `<` both) |
| DSC-T-05 **P0** | integration | DSC-AC-6, FAIR-02 | Boost configurable to zero | Policy `ranking.weights.new_cook_boost = 0` (others renormalised) | search with A, B of T-01 | B contributes 0; ordering equals ordering computed without B |
| DSC-T-06 | unit | §3.2 L | Reliability prior and window | assigned 0; assigned 10 fulfilled 5 | computeScore L; stats requested with `sinceDate = today − 90` | 0.95; (9.5+5)/20 = 0.725; window from policy key |
| DSC-T-07 | unit | §3.2 P, H | Proximity and headroom clamps | — | distance 12 km; max 0 | P = 0; H = 0 |
| DSC-T-08 **P0** | integration | DSC-AC-2, DSC-BR-3 | Allergen is hard filter, not weight | Customer peanut-allergic; Cook Top (best score, plan does not exclude peanut); Cook Low (worst score, plan excludes peanut) | search | only Low returned; Top absent from results and from `total` |
| DSC-T-09 **P0** | integration | DSC-AC-3, DSC-BR-3 | Jain hard filter | Jain customer; cook with only `veg` plan scoring max on all components | search | cook excluded |
| DSC-T-10 **P0** | integration | §11, DSC-BR-3 | Shared subscription — all people | seats 2: Jain member + peanut-allergic veg member; Cook J (jain, excludes []), Cook K (jain, excludes [peanut]) | search | only K returned; K.plans lists only the jain+peanut-excluding plan |
| DSC-T-11 **P0** | integration | DSC-AC-4, DSC-BR-1 | Area hard filter | Cook outside pincode list and radius, otherwise perfect | search | excluded; pending/suspended cooks covering point also excluded |
| DSC-T-12 **P0** | integration | DSC-BR-4 | Capacity hard filter (browse) | seats 2; Cook F minRemaining 1 over window; Cook G 3 | search; search `includeFull=true` | only G; then both, F `headroom.full:true` |
| DSC-T-13 | edge | §11, DSC-BR-4 | Blocked days ignored in minRemaining | 20-day window, cook unavailable 2 days, remaining 5 otherwise | search seats 2 | returned; `unavailableDates` lists the 2 days |
| DSC-T-14 | edge | §11 | No capacity settings | Verified yesterday, no settings | search; `includeFull=true` | excluded; shown with full:true |
| DSC-T-15 **P0** | integration | DSC-AC-5, DSC-FR-4 | Replacement filters | Date D; Cook O original; Cook U unavailable D; Cook R remaining 0; Cook V ok | `findReplacementCandidates({D, qty:1, excludeCookIds:[O]})` | [V] only |
| DSC-T-16 | integration | DSC-FR-4, §6 | No eligible replacement | All candidates excluded | call | `[]` (fulfilment escalates FUL-06) |
| DSC-T-17 | integration | DSC-BR-11 | Replacement plans sorted by price | Candidate with compatible plans 15000, 12000 | call | compatiblePlans [12000, 15000] |
| DSC-T-18 **P0** | unit | DSC-AC-9, DSC-BR-7 | Deterministic tie-break | Cooks with identical score inputs, distances 3 and 2 km; then equal distance, ids `aaa…`, `bbb…` | search 20× with shuffled service-return order | 2 km first; then `aaa` before `bbb`; identical order every call |
| DSC-T-19 | unit | DSC-BR-7 | 6-dp rounding before compare | Scores differ at 1e-9 | rank | treated equal → distance/cookId tie-break |
| DSC-T-20 | integration | DSC-BR-5 | Invalid weights normalised | Weights sum 1.2, one missing | search | scores use normalised weights; alert `ranking.policy_invalid` medium |
| DSC-T-21 | integration | §11, DSC-BR-5 | Policy loaded once per request | Policy changes mid-request (stubbed between cook scorings) | search | all cooks scored with same version; next request uses new |
| DSC-T-22 **P0** | security | DSC-AC-7, DSC-BR-10 | No PII / no breakdown for customers | Customer & public tokens | GET /discovery/cooks and /:cookId; scan JSON | no phone, kitchen street, kitchen lat/lng, `breakdown`, `score`; distanceKm 1 dp |
| DSC-T-23 **P0** | security | DSC-AC-8, §10 | addressId IDOR | Customer A, B's address id | GET ?addressId=B's | 404; addressId without token → 401 |
| DSC-T-24 | security | §10, DSC-FR-6 | Admin debug only for admin | Customer token; admin token | GET /admin/discovery/ranking | 403; admin gets breakdown + `filteredOut` reasons |
| DSC-T-25 | negative | §8 | Input validation | — | both addressId & lat/lng; pincode `012345`; seats 7; allergens 11; startDate today+61; limit 51; offset 1001 | 400 VALIDATION_FAILED each |
| DSC-T-26 | integration | §5 | Defaults from dietary profile | Customer profile Jain + peanut; no diet params | GET ?addressId | filters as Jain + peanut (same result as explicit params) |
| DSC-T-27 | integration | §9 | Degrade on stats failure, fail closed on filters | support stats throws; then capacity throws | search | priors used (R .75, L .95) + warning log; capacity failure → 503 DEPENDENCY_UNAVAILABLE |
| DSC-T-28 | performance | NFR-06, §4 | Latency and no N+1 | 100 serving cooks, Postgres | 200 searches | p95 ≤ 300 ms; one call per dependency service per request |
| DSC-T-29 | integration | DSC-BR-8, Q12 | Window from working days and cutoff | Longest plan 20 days; holiday in range; now past tomorrow's cutoff | search without startDate | window starts day after tomorrow; 20 working days skipping holiday |
| DSC-T-30 | security | §5 | Rate limit | Public IP | 61 requests in 1 min | 61st → 429 RATE_LIMITED |

Total: 30 cases, 14 P0.
