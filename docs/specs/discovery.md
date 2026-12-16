# Discovery — Specification
Requirements covered: CUS-01, CUS-02, FUL-03, FAIR-01, FAIR-02, NFR-03, NFR-06
Open questions touched: Q10 (replacement filters), Q12 (working days for headroom window), Q20 (weights, priors, new-cook boost)

## 1. Purpose
Find and rank cooks for (a) a customer browsing near an address and (b) fulfilment looking for a replacement cook for one order/date. Applies **hard filters first** (never weighted) and then the **fair ranking score** (ADR-13) with all weights from policy (Q20). Stateless: owns no tables; composes cooks, menus, capacity, support (ratings) and orders (reliability) via their service interfaces.

## 2. Functional requirements
| ID | Requirement | Req IDs |
|----|-------------|---------|
| DSC-FR-1 | Search cooks for a location (saved address or lat/lng+pincode) with diet, allergens, seats (people), start date. | CUS-01, CUS-02 |
| DSC-FR-2 | Each result: public profile, distance, rating (raw avg + count), new-cook badge, compatible plans with prices, headroom over window, unavailable dates in window. | CUS-01 |
| DSC-FR-3 | Cook detail for a location: serves flag, compatible plans, this/next week published menu, headroom. | CUS-01 |
| DSC-FR-4 | Replacement candidates for (date, location, people's diets/allergens, qty, exclusions), ranked, used by fulfilment. | FUL-03, Q10 |
| DSC-FR-5 | Fair ranking: Bayesian rating, reliability, proximity, headroom, new-cook boost; weights from policy. | FAIR-01, FAIR-02, Q20 |
| DSC-FR-6 | Admin ranking debug view with score breakdown for a location. | ADM-02 |

## 3. Business rules
### 3.1 Hard filters (all must pass; order = cheapest first)
| ID | Filter | Source |
|----|--------|--------|
| DSC-BR-1 | Cook `verified` and serves the location (pincode list OR radius). | `cooks.findCooksServing` |
| DSC-BR-2 | Not in `excludeCookIds` (replacement: original cook + already-tried). | input |
| DSC-BR-3 | Has ≥1 active plan compatible with **every** person (diet lattice + `person.allergens ⊆ plan.excludes_allergens`). | `menus.findCompatiblePlans` |
| DSC-BR-4 | Replacement: available on `date` (no unavailability, not blocked) and `remaining(date) ≥ qty`. Browse: `minRemaining` over window (non-blocked days) ≥ seats, unless `includeFull=true`. | `cooks.getUnavailableOn`, `capacity.getHeadroom` |
Allergen/Jain/area/capacity **never** contribute to the score (ADR-13). FAIR-01's "dietary match" is therefore realised as filter DSC-BR-3, not as a weight.

### 3.2 Score (Q20 — every constant is a policy key)
`score = w.rating·R + w.reliability·L + w.proximity·P + w.headroom·H + w.new_cook_boost·B`, each component ∈ [0,1]:

| Comp | Formula | Policy keys (default, source) |
|------|---------|-------------------------------|
| R | `bayes = (C·m + Σr)/(m + n)`; `R = (bayes − 1)/4` (ratings 1–5) | `ranking.rating_prior` = 4.0, `ranking.rating_prior_weight` = 10 (Q20/ADR-13) |
| L | `(p·k + fulfilled)/(k + assigned)` over last `window` days | `ranking.reliability_prior` = 0.95 (ADR-13); `ranking.reliability_prior_weight` = 10, `ranking.reliability_window_days` = 90 (**new keys**, NQ-D1) |
| P | `max(0, 1 − distanceKm / norm)` | `ranking.proximity_norm_km` = 10 (**new key**, NQ-D1) |
| H | replacement: `remaining(date)/max(date)`; browse: `min over non-blocked window days of remaining/max` (max 0 → 0) | — |
| B | 1 if `today − verified_at < D days` OR `rating_count < N`, else 0 | `ranking.new_cook_boost_days` = 30, `ranking.new_cook_boost_max_ratings` = 20 (Q20; "OR" semantics see NQ-D2) |
| w | `ranking.weights` = `{rating:.35, reliability:.25, proximity:.2, headroom:.1, new_cook_boost:.1}` (Q20) | |

| ID | Rule |
|----|------|
| DSC-BR-5 | Policy read once per request (`policy.get(key, now)`). If weights are missing a key, negative, or don't sum to 1 (±1e-6): normalise by sum, raise alert `ranking.policy_invalid` (medium). |
| DSC-BR-6 | `fulfilled` / `assigned` definitions are owned by orders (`getCookReliabilityStats`); whether pre-announced unavailability counts against reliability is open (NQ-D3). |
| DSC-BR-7 | Tie-break: score desc → distanceKm asc → cookId asc (deterministic, testable). Scores rounded to 6 dp before comparison. |
| DSC-BR-8 | Browse window = next `Lmax` working days from `startDate` (Q12 calendar via core `calendar.workingDays(from, n)`), `Lmax` = longest compatible plan length; `startDate` default = first working day whose change cutoff (Q2) has not passed. |
| DSC-BR-9 | Displayed rating = raw average (1 dp) + count; ranking uses Bayesian value. Cooks with `n = 0` display "New". |
| DSC-BR-10 | Responses never include cook phone, kitchen street address, or kitchen lat/lng; distance only (0.1 km). Score breakdown only for admin. |
| DSC-BR-11 | Replacement candidates' compatible plans sorted by price asc; plan choice for cook payout is fulfilment's (Q10, NQ-M2). |

## 4. Data model
No owned tables. Read models (all via services):
| Data | Service |
|------|---------|
| verified cooks serving point + distance | `cooks.findCooksServing`, `cooks.getPublicProfiles`, `cooks.getCooks` (for `verifiedAt`) |
| unavailability | `cooks.getUnavailableOn` |
| compatible plans, menus | `menus.findCompatiblePlans`, `menus.getPublishedMenu` |
| headroom | `capacity.getHeadroom` |
| rating stats `{count, sum}` | `support.getCookRatingStatsBulk(cookIds)` → `Map<cookId,{count,sum}>` (docs/contracts.md) |
| reliability `{assigned, fulfilled}` | `orders.getCookReliabilityStats(cookIds, sinceDate)` (**required from orders**; adds discovery→orders dependency, NQ-D4) |
| address / dietary profile | `identity.assertAddressUsable`, `identity.getDietaryProfile` |
Performance budget: one batched call per service per request (no N+1); p95 ≤ 300 ms for 100 serving cooks (NFR-06). Optional 60 s in-process cache of rating/reliability stats.

## 5. API
| Method | Path | Role | Request | Response | Errors |
|--------|------|------|---------|----------|--------|
| GET | /discovery/cooks | public or customer | `?addressId` (customer) **or** `?lat&lng&pincode`; `diet?`, `allergens?` (csv), `seats?`=1 (1–6), `startDate?`, `includeFull?`=false, `limit?`=20 (≤50), `offset?`=0 | `{items: CookCard[], total, window:{from,to,workingDays}}` | VALIDATION_FAILED, NOT_FOUND (address), RATE_LIMITED |
| GET | /discovery/cooks/:cookId | public or customer | same location/diet params | `CookDetail` | NOT_FOUND (not verified) |
| GET | /admin/discovery/ranking | admin | same as search + `date?` (replacement mode) + `excludeCookIds?` | `{items: Array<CookCard & {breakdown:{R,L,P,H,B,weights,score}, filteredOut:[{cookId, reason}]}>}` | — |

- Customer with `addressId` and no explicit `diet/allergens` → defaults from own `identity.getDietaryProfile`.
- `CookCard = {cookId, displayName, locality, cuisineTags, photoRef, distanceKm, rating:{avg|null, count}, isNew, plans:[{planId, name, dietaryTag, excludesAllergens, lengthWorkingDays, pricePerMealPaise}], headroom:{minRemaining, full:boolean}, unavailableDates: string[]}`.
- `CookDetail = CookCard & {bio, serves:boolean, menus:{current: WeeklyMenu|null, next: WeeklyMenu|null}}` (`serves=false` still returns profile but no plans).
Public endpoints rate-limited 60 req/min per IP.

## 6. Service interface
All functions accept optional trailing `tx?: Tx`.
```ts
export interface PersonNeed { diet: DietaryTag; allergens: Allergen[] }
export interface ScoreBreakdown { R: number; L: number; P: number; H: number; B: 0|1; score: number }
export interface RankedCook { cookId: string; distanceKm: number; score: number; breakdown: ScoreBreakdown;
  compatiblePlans: Plan[]; remaining: number; isNew: boolean }

searchCooks(input: { point: GeoPoint; people: PersonNeed[]; seats: number; startDate?: string;
  includeFull?: boolean; limit?: number; offset?: number }, tx?: Tx)
  : Promise<{ items: RankedCook[]; total: number; window: { from: string; to: string; dates: string[] } }>
findReplacementCandidates(input: { date: string; point: GeoPoint; people: PersonNeed[]; qty: number;
  excludeCookIds: string[]; limit?: number }, tx?: Tx): Promise<RankedCook[]>   // empty array = none eligible (fulfilment escalates, FUL-06)
// pure, exported for tests and admin
computeScore(inputs: { ratingCount: number; ratingSum: number; assigned: number; fulfilled: number;
  distanceKm: number; remaining: number; maxMeals: number; verifiedAt: string; today: string },
  policy: RankingPolicy): ScoreBreakdown
loadRankingPolicy(at?: Date, tx?: Tx): Promise<RankingPolicy>
```
Candidates are a ranking snapshot, not a hold: fulfilment must call `capacity.reserve` and fall through to the next candidate on `CAPACITY_EXHAUSTED`/`COOK_UNAVAILABLE`.

## 7. Events / notifications / alerts emitted
| Alert | Trigger |
|-------|---------|
| `ranking.policy_invalid` (medium) | DSC-BR-5 |
| `discovery.no_supply` (low, deduped per pincode per day) | browse returns 0 results for a pincode with `includeFull=true` (demand signal for ops) |
No domain events.

## 8. Validations
- Exactly one of `addressId` or (`lat`,`lng`,`pincode`); lat/lng numeric ranges; pincode `^[1-9][0-9]{5}$`.
- `diet` ∈ enum; `allergens` subset of enum (deduplicated, ≤ 10); `seats` 1–6; `startDate` ≥ today, ≤ today+60; `limit` 1–50; `offset` ≥ 0 ≤ 1000.
- Replacement `qty` ≥ 1; `people.length` ≥ 1.

## 9. Error handling
| Code | HTTP |
|------|------|
| VALIDATION_FAILED | 400 |
| UNAUTHENTICATED (addressId without token) | 401 |
| FORBIDDEN (debug endpoint non-admin) | 403 |
| NOT_FOUND (foreign/deleted address, non-verified cook) | 404 |
| RATE_LIMITED | 429 |
A failing dependency (support/orders stats) degrades: use priors (n=0 / assigned=0) and log warning; filters never degrade (fail closed → 503 `DEPENDENCY_UNAVAILABLE`).

## 10. Permissions
| Endpoint | Rule |
|----------|------|
| /discovery/cooks* with lat/lng | public |
| /discovery/cooks* with addressId | customer; address must be owned (`identity.assertAddressUsable`) |
| /admin/discovery/ranking | admin any scope |
| `findReplacementCandidates` | service-only (fulfilment, ops) |

## 11. Edge cases
- All cooks full → empty list (browse) / `[]` (replacement → FUL-06 escalation); `includeFull=true` shows them with `full:true`.
- Shared subscription with a Jain member and a peanut-allergic member → plan must satisfy both (Jain tag AND excludes peanut).
- New cook with zero ratings and zero orders → R=0.75, L=prior, B=1.
- Cook with unavailability on 2 days of a 20-day window → not excluded (blocked days ignored in `minRemaining`), `unavailableDates` listed; subscriptions decides how to handle those days.
- Cook verified yesterday but no capacity settings → remaining 0 → filtered (browse) unless `includeFull`.
- Policy change mid-day → subsequent requests use the new version; within one request the policy is loaded once (no mixed weights).
- Equal scores → deterministic order (DSC-BR-7).

## 12. Acceptance criteria
- DSC-AC-1 Given Cook A (n=50, Σr=210, assigned 100, fulfilled 98, 2 km, remaining 5/20, verified 200 days ago) and Cook B (n=0, assigned 0, 4 km, remaining 10/10, verified 5 days ago) with default policy, then A.score = 0.706401 ± 1e-6, B.score = 0.820000 ± 1e-6 and B ranks first.
- DSC-AC-2 Given a peanut-allergic customer, then no cook lacking a plan that excludes peanut is returned, regardless of score.
- DSC-AC-3 Given a Jain customer and a cook with only a `veg` plan, then that cook is excluded.
- DSC-AC-4 Given a cook not serving the pincode and outside radius, then excluded.
- DSC-AC-5 Given replacement for date D and a cook unavailable on D, then excluded; the original cook (in `excludeCookIds`) is excluded.
- DSC-AC-6 Given policy `ranking.weights.new_cook_boost = 0`, then B does not affect ordering (FAIR-02 configurable).
- DSC-AC-7 Given a customer response, then no score breakdown, phone, kitchen street or lat/lng appears.
- DSC-AC-8 Given customer A passes customer B's `addressId`, then 404.
- DSC-AC-9 Given two cooks with identical inputs, then ordering is by distance then cookId, stable across calls.
