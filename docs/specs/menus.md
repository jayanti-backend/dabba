# Menus — Specification
Requirements covered: COK-02, COK-03, CUS-01 (menu/price/plan display), CUS-02, CUS-09 (safety contract), FUL-03 (dietary compatibility), NFR-02 (integer paise)
Open questions touched: Q2 (cutoff locks a menu day), Q10 (replacement plan/price), Q12 (working days), Q16 (price change effect)

## 1. Purpose
A cook's item library, weekly menus (per date, per dietary variant), and subscription plans (lunch, price per meal, length in working days, dietary promise). Provides the **dietary/allergen compatibility contract** used as a hard filter by discovery and fulfilment, and the price snapshot used by subscriptions.

## 2. Functional requirements
| ID | Requirement | Req IDs |
|----|-------------|---------|
| MNU-FR-1 | Cook manages menu items: name, description, dietary tag, allergens, photo ref, active flag. | COK-02 |
| MNU-FR-2 | Cook drafts a weekly menu (Mon-start week): for each date and each offered dietary variant, a list of items. | COK-02 |
| MNU-FR-3 | Cook publishes the week; published days stay editable until that date's change cutoff. | COK-02, Q2 |
| MNU-FR-4 | Cook creates subscription plans: name, `dietary_tag`, `excludes_allergens`, `meals_per_day=1`, `meal_slot='lunch'`, `length_working_days`, `price_per_meal_paise`. | COK-02, CUS-03 |
| MNU-FR-5 | Cook changes a plan's price; every change appended to price history with `effective_from`. | COK-03, Q16 |
| MNU-FR-6 | Customers read published menus and active plans of verified cooks. | CUS-01 |
| MNU-FR-7 | Pure compatibility functions (diet lattice, allergen exclusion) exported for discovery/fulfilment/orders. | CUS-02, FUL-03 |

## 3. Business rules
| ID | Rule |
|----|------|
| MNU-BR-1 | **Diet lattice** — customer diet → acceptable plan/item tags:<br>`jain`→{jain}; `no_onion_garlic`→{jain, no_onion_garlic}; `veg`→{veg, jain, no_onion_garlic}; `egg`→{egg, veg, jain, no_onion_garlic}; `non_veg`→all. (`no_onion_garlic` assumed vegetarian — NQ-M1.) |
| MNU-BR-2 | A plan is **compatible** with a person iff `plan.dietary_tag ∈ acceptable(person.diet)` AND `person.allergens ⊆ plan.excludes_allergens`. Allergen safety is a promise on the plan, not inferred from the current menu (conservative: menus for future weeks don't exist yet). |
| MNU-BR-3 | Menu variant integrity (checked on save of a published menu and on publish): each item under variant `V` has `item.dietary_tag ∈ acceptable(V)`, and contains no allergen in the union of `excludes_allergens` of the cook's active plans with `dietary_tag = V`. |
| MNU-BR-4 | Publish requires: every working day (Q12 calendar) of the week has ≥1 item for every variant that has an active plan. Non-working days may be empty. |
| MNU-BR-5 | A menu day is **locked** once `now ≥ cutoff_instant(date)` (policy `cutoff.change_hours_before_delivery_day`, Q2). Locked days cannot change. |
| MNU-BR-6 | Plans are lunch only, `meals_per_day = 1` (DB CHECK). Multiple plans per cook allowed (e.g. Veg 20-day, Jain 20-day). |
| MNU-BR-7 | Immutable after creation: `dietary_tag`, `length_working_days`, `meal_slot`. `excludes_allergens` may only grow (removing an exclusion could endanger existing subscribers) → otherwise create a new plan. |
| MNU-BR-8 | Price change (Q16 default): appended to `plan_prices` with `effective_from = now()`; applies to new subscriptions and next renewal; active subscription periods keep their snapshot (subscriptions owns the snapshot). Cooks set prices freely (T10) within validation bounds. |
| MNU-BR-9 | Retiring a plan hides it from discovery and new subscriptions; existing subscriptions unaffected until renewal (subscriptions decides renewal behaviour). |
| MNU-BR-10 | Replacement pricing (Q10 default): customer billed original price; replacement cook paid **their own** price. Which of the replacement cook's plans defines "own price" is open (NQ-M2); service returns compatible plans sorted by price. |
| MNU-BR-11 | Only menus of `verified` cooks are publicly readable; draft weeks never public. |

## 4. Data model
```sql
CREATE TABLE menu_items (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cook_id      uuid NOT NULL REFERENCES cooks(id),
  name         text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 80),
  description  text CHECK (char_length(description) <= 300),
  dietary_tag  text NOT NULL CHECK (dietary_tag IN ('veg','non_veg','egg','jain','no_onion_garlic')),
  allergens    text[] NOT NULL DEFAULT '{}' CHECK (allergens <@ ARRAY['peanut','tree_nut','dairy','gluten',
                 'soy','sesame','egg','fish','shellfish','mustard']::text[]),
  photo_ref    text,
  is_active    boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX menu_items_cook_idx ON menu_items (cook_id) WHERE is_active;

CREATE TABLE weekly_menus (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cook_id      uuid NOT NULL REFERENCES cooks(id),
  week_start   date NOT NULL CHECK (extract(isodow FROM week_start) = 1),
  status       text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  published_at timestamptz,
  version      integer NOT NULL DEFAULT 1,          -- optimistic concurrency
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cook_id, week_start)
);

CREATE TABLE weekly_menu_entries (
  menu_id     uuid NOT NULL REFERENCES weekly_menus(id) ON DELETE CASCADE,
  date        date NOT NULL,
  variant     text NOT NULL CHECK (variant IN ('veg','non_veg','egg','jain','no_onion_garlic')),
  item_id     uuid NOT NULL REFERENCES menu_items(id),
  sort_order  smallint NOT NULL DEFAULT 0,
  PRIMARY KEY (menu_id, date, variant, item_id)
);
-- app check: date BETWEEN week_start AND week_start + 6

CREATE TABLE subscription_plans (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cook_id              uuid NOT NULL REFERENCES cooks(id),
  name                 text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 60),
  dietary_tag          text NOT NULL CHECK (dietary_tag IN ('veg','non_veg','egg','jain','no_onion_garlic')),
  excludes_allergens   text[] NOT NULL DEFAULT '{}' CHECK (excludes_allergens <@ ARRAY['peanut','tree_nut',
                         'dairy','gluten','soy','sesame','egg','fish','shellfish','mustard']::text[]),
  meal_slot            text NOT NULL DEFAULT 'lunch' CHECK (meal_slot = 'lunch'),
  meals_per_day        smallint NOT NULL DEFAULT 1 CHECK (meals_per_day = 1),
  length_working_days  smallint NOT NULL CHECK (length_working_days BETWEEN 1 AND 31),   -- NQ-M3
  price_per_meal_paise bigint NOT NULL CHECK (price_per_meal_paise BETWEEN 1000 AND 100000), -- ₹10–₹1000
  status               text NOT NULL DEFAULT 'active' CHECK (status IN ('active','retired')),
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX plans_cook_active_idx ON subscription_plans (cook_id) WHERE status = 'active';

CREATE TABLE plan_prices (                          -- append-only history
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id              uuid NOT NULL REFERENCES subscription_plans(id),
  price_per_meal_paise bigint NOT NULL CHECK (price_per_meal_paise BETWEEN 1000 AND 100000),
  effective_from       timestamptz NOT NULL DEFAULT now(),
  changed_by           uuid NOT NULL REFERENCES users(id),
  UNIQUE (plan_id, effective_from)
);
-- trigger rejects UPDATE/DELETE on plan_prices; subscription_plans.price_per_meal_paise = latest row (same tx)
```

## 5. API
| Method | Path | Role | Request | Response | Errors |
|--------|------|------|---------|----------|--------|
| GET | /cooks/me/menu-items | cook | `?includeInactive` | `MenuItem[]` | — |
| POST | /cooks/me/menu-items | cook | `{name, description?, dietaryTag, allergens[], photoRef?}` | `MenuItem` | VALIDATION_FAILED |
| PATCH | /cooks/me/menu-items/:id | cook (owner) | partial + `isActive` | `MenuItem` | NOT_FOUND, ITEM_IN_LOCKED_MENU |
| GET | /cooks/me/menus/:weekStart | cook | — | `WeeklyMenu` (draft or published) | NOT_FOUND |
| PUT | /cooks/me/menus/:weekStart | cook | `{version?, days:[{date, variants:[{variant, itemIds[]}]}]}` | `WeeklyMenu` | MENU_DAY_LOCKED, VARIANT_ITEM_INCOMPATIBLE, ALLERGEN_CONFLICT, VERSION_CONFLICT, NOT_FOUND (foreign item) |
| POST | /cooks/me/menus/:weekStart/publish | cook | `{version}` | `WeeklyMenu` | MENU_INCOMPLETE `{missing:[{date,variant}]}`, VERSION_CONFLICT |
| GET | /cooks/me/plans | cook | — | `Plan[]` (+ price history) | — |
| POST | /cooks/me/plans | cook | `{name, dietaryTag, excludesAllergens[], lengthWorkingDays, pricePerMealPaise}` | `Plan` | VALIDATION_FAILED (allowed before verification; public only once verified) |
| PATCH | /cooks/me/plans/:id | cook (owner) | `{name?, pricePerMealPaise?, excludesAllergens?, status?}` | `Plan` | IMMUTABLE_FIELD, EXCLUSION_REMOVAL_FORBIDDEN, NOT_FOUND |
| GET | /cooks/:cookId/menus/:weekStart | public | — | published `WeeklyMenu` | NOT_FOUND |
| GET | /cooks/:cookId/plans | public | — | active `Plan[]` | NOT_FOUND |
| GET | /admin/cooks/:cookId/menus/:weekStart, /admin/cooks/:cookId/plans | admin | — | as cook view | — |

`WeeklyMenu = {id, cookId, weekStart, status, version, publishedAt, days:[{date, locked, variants:[{variant, items: MenuItem[], allergens: Allergen[]}]}]}` — `allergens` = union of item allergens.
`Plan = {id, cookId, name, dietaryTag, excludesAllergens, mealSlot, mealsPerDay, lengthWorkingDays, pricePerMealPaise, status}`.

## 6. Service interface
All functions accept optional trailing `tx?: Tx`. Money as `number` (integer paise, `Number.isSafeInteger`).
```ts
export interface PlanPriceSnapshot { planId: string; priceId: string; pricePerMealPaise: number; effectiveFrom: string }
export interface MealForDate { cookId: string; date: string; variant: DietaryTag; published: boolean;
  items: Array<{ id: string; name: string; dietaryTag: DietaryTag; allergens: Allergen[] }>; allergens: Allergen[] }

// pure
acceptableTags(diet: DietaryTag): DietaryTag[]
isPlanCompatible(plan: Pick<Plan,'dietaryTag'|'excludesAllergens'>, person: { diet: DietaryTag; allergens: Allergen[] }): boolean

// reads
getPlan(planId: string, tx?: Tx): Promise<Plan>                                         // NOT_FOUND
getPlanPriceAt(planId: string, at: Date, tx?: Tx): Promise<PlanPriceSnapshot>             // price snapshot for subscribe/renew (Q16)
listActivePlans(cookIds: string[], tx?: Tx): Promise<Plan[]>
findCompatiblePlans(cookIds: string[], people: Array<{ diet: DietaryTag; allergens: Allergen[] }>, tx?: Tx)
  : Promise<Map<string, Plan[]>>    // cookId -> active plans compatible with ALL given people, sorted by price asc
getMealForDate(cookId: string, date: string, variant: DietaryTag, tx?: Tx): Promise<MealForDate|null>
getPublishedMenu(cookId: string, weekStart: string, tx?: Tx): Promise<WeeklyMenu|null>
checkMealCompatibility(cookId: string, date: string, person: { diet: DietaryTag; allergens: Allergen[] }, tx?: Tx)
  : Promise<{ compatible: boolean; reasons: Array<'NO_MENU'|'DIET_MISMATCH'|'ALLERGEN'> }>   // orders, fulfilment
// Plan = { id, cookId, name, dietaryTag, excludesAllergens, mealSlot, lengthWorkingDays, pricePerMealPaise, status } (docs/contracts.md)
```

## 7. Events / notifications / alerts emitted
| Event | Payload | Consumers |
|-------|---------|-----------|
| `menu.published` | `{cookId, weekStart, menuId}` | notifications (subscribers of cook, via subscriptions lookup) |
| `menu.day_changed` | `{cookId, date, variant, before: itemIds[], after: itemIds[]}` | orders/notifications (inform subscribers before cutoff) |
| `plan.price_changed` | `{planId, cookId, oldPaise, newPaise, effectiveFrom}` | subscriptions (renewal quotes), notifications |
| `plan.retired` | `{planId, cookId}` | subscriptions |
Alert: job at `cutoff_instant(Monday)` − 24 h: cook with active plans and no published menu for next week → `menu.not_published` (medium). Behaviour if never published is open (NQ-M4).

## 8. Validations
- `weekStart` must be a Monday, ≥ current week; ≤ 8 weeks ahead.
- Entry dates inside the week; items must belong to the cook and be active; ≤ 8 items per (date, variant).
- `variant` must equal the `dietary_tag` of at least one active plan, else VARIANT_WITHOUT_PLAN.
- Prices integer paise; reject decimals/strings with fractions.
- `allergens`/`excludesAllergens` deduplicated; enum-checked.

## 9. Error handling
| Code | HTTP |
|------|------|
| VALIDATION_FAILED, VARIANT_WITHOUT_PLAN | 400 |
| FORBIDDEN | 403 |
| NOT_FOUND | 404 |
| VERSION_CONFLICT | 409 |
| MENU_DAY_LOCKED, ITEM_IN_LOCKED_MENU | 409 |
| VARIANT_ITEM_INCOMPATIBLE, ALLERGEN_CONFLICT (`details:{date, variant, itemId, allergen}`), MENU_INCOMPLETE | 422 |
| IMMUTABLE_FIELD, EXCLUSION_REMOVAL_FORBIDDEN | 422 |

## 10. Permissions
| Endpoint | Rule |
|----------|------|
| /cooks/me/* | role cook; cook resolved from `req.user.id`; item/plan/menu must belong to that cook (else 404) |
| public reads | only `verified` cooks, only `published` menus, only `active` plans |
| /admin/... | admin any scope, read-only (ops does not edit cook menus or prices — T10) |

## 11. Edge cases
- Cook deactivates an item used in a future unlocked day → allowed; day keeps the item until edited (shown with `inactive` flag). If in a locked day → ITEM_IN_LOCKED_MENU for content edits (name/tags/allergens); deactivation allowed.
- Editing an item's allergens to include a plan-excluded allergen while used in unlocked published days → ALLERGEN_CONFLICT.
- Two tabs editing the same week → optimistic `version` → VERSION_CONFLICT.
- Price change at 23:59 while a customer subscribes → subscriptions snapshots via `getPlanPriceAt(planId, subscribe_time)`; deterministic by `effective_from`.
- Plan retired while customer is on checkout screen → subscriptions must re-check `status='active'`.
- Week containing a public holiday (Q12) → that day may be empty.

## 12. Acceptance criteria
- MNU-AC-1 Given a Jain customer, then `isPlanCompatible` is true only for plans tagged `jain`; a `veg` customer accepts `veg`, `jain`, `no_onion_garlic`.
- MNU-AC-2 Given a peanut-allergic person and a plan without `peanut` in `excludes_allergens`, then incompatible even if current menu has no peanut.
- MNU-AC-3 Given a `veg` plan excluding `peanut`, when saving an item with `peanut` under variant `veg`, then 422 ALLERGEN_CONFLICT.
- MNU-AC-4 Given a working day missing the `jain` variant while a Jain plan is active, when publishing, then 422 MENU_INCOMPLETE listing that date.
- MNU-AC-5 Given now is past the cutoff for date D, when editing D, then 409 MENU_DAY_LOCKED.
- MNU-AC-6 Given a price change from 12000 to 13000 paise at T, then `getPlanPriceAt(plan, T−1s)` = 12000 and `getPlanPriceAt(plan, T)` = 13000; history row is immutable.
- MNU-AC-7 Given a plan, when PATCH sets `meals_per_day` or `lengthWorkingDays`, then 422 IMMUTABLE_FIELD.
- MNU-AC-8 Given cook A, when PATCHing cook B's plan, then 404.
