# Menus — Test Cases
Spec: `docs/specs/menus.md`. **P0** = mandatory automated test. Clock injected (Asia/Kolkata); policy `cutoff.change_hours_before_delivery_day = 14` (Q2 default) unless stated. Cook A verified with active plans `Veg-20` (veg, excludes [peanut]) and `Jain-20` (jain, excludes []) unless stated.

| ID | Type | Requirement/AC | Scenario | Preconditions | Steps | Expected |
|----|------|----------------|----------|---------------|-------|----------|
| MNU-T-01 **P0** | unit | MNU-AC-1, MNU-BR-1 | Diet lattice | — | `acceptableTags` for each of jain, no_onion_garlic, veg, egg, non_veg | jain→{jain}; nog→{jain,nog}; veg→{veg,jain,nog}; egg→{egg,veg,jain,nog}; non_veg→all 5 |
| MNU-T-02 **P0** | unit | MNU-AC-1, MNU-BR-2 | Jain person vs plans | Plans tagged jain, veg, no_onion_garlic | `isPlanCompatible` with `{diet:'jain', allergens:[]}` | true only for jain plan |
| MNU-T-03 **P0** | unit | MNU-AC-2, MNU-BR-2 | Allergen promise on plan, not menu | Plan veg excludes [] ; current menu has no peanut items | `isPlanCompatible(plan, {veg,[peanut]})` | false |
| MNU-T-04 | unit | MNU-BR-2 | Allergen subset | Plan excludes [peanut, dairy] | person allergens [peanut]; then [peanut, gluten] | true; false |
| MNU-T-05 | integration | MNU-FR-1 | Create menu item | Cook A | POST menu-items valid body, allergens `['dairy','dairy']` | 201; allergens deduped `['dairy']`; owned by A |
| MNU-T-06 | negative | MNU-FR-1, §8 | Invalid item | — | name 1 char; description 301 chars; dietaryTag `vegan`; allergen `kiwi` | 400 VALIDATION_FAILED each |
| MNU-T-07 | integration | MNU-FR-2 | Save draft week | Monday W ≥ current week | PUT menus/W with veg & jain items per working day | 200; status `draft`; version 1→2 |
| MNU-T-08 | negative | §8 | weekStart not Monday / out of range | — | PUT with Tuesday; past week; W+9 weeks | 400 VALIDATION_FAILED each |
| MNU-T-09 | negative | §8 | Entry date outside week | — | PUT with date = W+7 | 400 VALIDATION_FAILED |
| MNU-T-10 | negative | §8 | > 8 items per (date, variant) | — | PUT 9 items for one veg day | 400 VALIDATION_FAILED |
| MNU-T-11 | negative | §8 | Variant without plan | No egg plan | PUT entries under `egg` | 400 VARIANT_WITHOUT_PLAN |
| MNU-T-12 **P0** | negative | MNU-BR-3 | Item tag incompatible with variant | Item tagged non_veg | Put it under `veg`; then veg item under `jain` | 422 VARIANT_ITEM_INCOMPATIBLE (both) |
| MNU-T-13 **P0** | negative | MNU-AC-3, MNU-BR-3 | Allergen conflict on save | Veg-20 excludes peanut | Put peanut item under `veg` | 422 ALLERGEN_CONFLICT `details:{date,variant,itemId,allergen:'peanut'}` |
| MNU-T-14 | edge | MNU-BR-3 | Allergen union across plans | Two veg plans excluding [peanut] and [dairy] | Put dairy item under `veg` | 422 ALLERGEN_CONFLICT (allergen dairy) |
| MNU-T-15 **P0** | negative | MNU-AC-4, MNU-BR-4 | Publish incomplete | Wed missing jain variant | POST publish `{version}` | 422 MENU_INCOMPLETE `missing:[{date:Wed, variant:'jain'}]`; status still draft |
| MNU-T-16 | integration | MNU-BR-4, Q12 | Holiday may be empty | Calendar marks Thu holiday; Thu empty | publish | 200 published; event `menu.published` |
| MNU-T-17 **P0** | negative | MNU-AC-5, MNU-BR-5 | Locked day edit | Published W; now ≥ cutoff_instant(D) | PUT changing D's items | 409 MENU_DAY_LOCKED; D unchanged |
| MNU-T-18 | edge | MNU-BR-5 | Cutoff boundary | Cutoff D = T | edit at T−1s; edit at T | 200 with event `menu.day_changed`; 409 |
| MNU-T-19 | integration | MNU-BR-5 | Cutoff from policy | Policy set to 24 | edit D at D−20h | 409 MENU_DAY_LOCKED (not hard-coded 14) |
| MNU-T-20 **P0** | integration | §11, MNU-FR-3 | Concurrent edit (two tabs) | Menu version 3 | Two PUTs both with `version:3` | one 200 (version 4), other 409 VERSION_CONFLICT |
| MNU-T-21 | edge | §11 | Deactivate item in locked day | Item used on locked D | PATCH `isActive:false`; PATCH allergens | deactivate 200; allergens edit 409 ITEM_IN_LOCKED_MENU |
| MNU-T-22 | edge | §11, MNU-BR-3 | Item allergen edit conflicts with unlocked published day | Item under veg on unlocked day | PATCH item allergens add peanut | 422 ALLERGEN_CONFLICT |
| MNU-T-23 | integration | MNU-FR-4, MNU-BR-6 | Create plan | Cook A (pending verification ok) | POST plans valid | 201; meal_slot lunch, meals_per_day 1; price history row created |
| MNU-T-24 | negative | MNU-BR-6, §4 | Plan bounds | — | price 999; price 100001; price 12000.5; length 0 / 32; mealsPerDay 2 | 400 VALIDATION_FAILED each (or DB CHECK) |
| MNU-T-25 **P0** | integration | MNU-AC-6, MNU-BR-8 | Price snapshot by time | Price 12000; change to 13000 at T | `getPlanPriceAt(T−1s)`, `getPlanPriceAt(T)` | 12000; 13000; event `plan.price_changed {oldPaise:12000,newPaise:13000}` |
| MNU-T-26 **P0** | security | MNU-AC-6, MNU-FR-5 | Price history append-only | plan_prices row exists | Direct SQL UPDATE / DELETE on plan_prices | rejected by trigger |
| MNU-T-27 **P0** | negative | MNU-AC-7, MNU-BR-7 | Immutable fields | Active plan | PATCH `dietaryTag`, `lengthWorkingDays`, `mealsPerDay` | 422 IMMUTABLE_FIELD each |
| MNU-T-28 | negative | MNU-BR-7 | Exclusions may only grow | Plan excludes [peanut] | PATCH `excludesAllergens:[peanut,dairy]`; then `[dairy]` | 200; 422 EXCLUSION_REMOVAL_FORBIDDEN |
| MNU-T-29 | integration | MNU-BR-9 | Retire plan | Active plan | PATCH `status:'retired'` | absent from GET /cooks/A/plans and `listActivePlans`; event `plan.retired` |
| MNU-T-30 **P0** | security | MNU-AC-8, §10 | Plan / item / menu IDOR | Cooks A, B | A PATCHes B's plan; A PUTs menu with B's itemId | 404 NOT_FOUND each; B data unchanged |
| MNU-T-31 | security | MNU-BR-11 | Public reads restricted | Pending cook P; cook A draft week W | GET /cooks/P/plans; GET /cooks/A/menus/W | 404 both |
| MNU-T-32 | security | §10 | Admin read-only | Ops admin | GET admin plans ok; PATCH /cooks/me/plans as admin | 200; 403 FORBIDDEN |
| MNU-T-33 | integration | MNU-FR-7, MNU-BR-10 | findCompatiblePlans for all people | Cook A plans veg(peanut-ex, 12000), jain(14000) | people `[{veg,[peanut]},{jain,[]}]` | A → [] (no plan fits both); people `[{veg,[]}]` → both sorted by price asc |
| MNU-T-34 | integration | MNU-FR-7 | getMealForDate | Published W | call for D, `jain` | items + union allergens; `published:true`; unpublished week → null |

Total: 34 cases, 13 P0.
