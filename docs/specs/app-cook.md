# Cook App — Specification
Requirements covered: COK-01..COK-10, CUS-09 (cook-facing dietary notes), FUL-01, FUL-05 (cook side), NFR-03, NFR-07, NFR-08
Open questions touched: Q3, Q5, Q10, Q12, Q16, Q17, Q20
App: `apps/cook` (Vite + React, mobile-first, `simple` density: 56 px targets, 18 px body — see `ui-system.md`).

## 1. Purpose
Give home cooks (often low-literacy, low-tech, shared phone) a very simple app to publish their weekly menu and capacity, see exactly what to cook today and for whom (with allergen warnings), declare "I can't cook" quickly, and see their weekly earnings.

## 2. Functional requirements
| ID | Requirement | Req IDs |
|----|-------------|---------|
| COKAPP-FR-1 | Phone OTP login (same flow as customer, bigger UI) | NFR-03 |
| COKAPP-FR-2 | Onboarding wizard (one question per screen, progress dots): name, kitchen name, address/pincode, service area (radius picker or pincodes), diet types cooked (Veg/Jain/Non-veg), kitchen photos, ID proof, FSSAI no. (optional), bank/UPI for payouts, submit for verification | COK-01, Q17 |
| COKAPP-FR-3 | Verification status screen (Pending / Approved / Needs changes with ops note) | COK-01 |
| COKAPP-FR-4 | Dish library: add/edit dish (photo, name, short description, diet tag, allergens checklist with icons) | COK-02 |
| COKAPP-FR-5 | Weekly menu editor: Mon–Fri grid, pick dish per day from library, copy last week, publish | COK-02 |
| COKAPP-FR-6 | Prices per plan: edit price; shows "Applies from <date> for new and renewing customers" (Q16) and "You get ₹X per meal after ₹Y fee" (Q5) | COK-03 |
| COKAPP-FR-7 | Capacity: default meals/day stepper + per-date overrides on a calendar; shows booked count; cannot go below booked | COK-04, COK-05 |
| COKAPP-FR-8 | "I can't cook" big action: pick dates (Today / Tomorrow / choose), reason (icons: Sick, No gas, Festival, Family, Other), preview consequence, confirm | COK-06, FUL-01 |
| COKAPP-FR-9 | Today's board: total meals; counts by dietary group (Veg / Jain / per allergen-free group); per-order card: seat first name, diet tag, allergen warnings, note; pickup time; prep status buttons | COK-07, COK-08 |
| COKAPP-FR-10 | Tomorrow preview (changes until cutoff shown as "may change till 22:00"; after cutoff "Final") | COK-07, Q2 |
| COKAPP-FR-11 | Earnings: this week (meals delivered, amount earned, fees, adjustments), payout history, weekly statement detail | COK-09 |
| COKAPP-FR-12 | Inbox + badge for new orders, changes, reallocated-in orders | COK-10 |
| COKAPP-FR-13 | Language switch (English default; Hindi-ready) and optional read-aloud (`speechSynthesis`) for board counts | NFR-08 |

## 3. Business rules (client side)
| ID | Rule |
|----|------|
| COKAPP-BR-1 | Capacity stepper min = `allocated` for that date (from server); server enforces `CAPACITY_BELOW_ALLOCATED` (ADR-03). |
| COKAPP-BR-2 | Unavailability consequence preview always shown before confirm, from `POST cooks/me/unavailability/preview`: number of affected meals, "Dabba will find another cook for your customers", "You will not be paid for these meals", and any late-notice note per policy (Q3). |
| COKAPP-BR-3 | Prep status transitions only forward: Confirmed → Preparing → Ready; "Handed over" is set by rider pickup, displayed read-only. |
| COKAPP-BR-4 | Allergen warnings always rendered as danger chip with icon + word ("No peanut") at top of order card; never truncated. |
| COKAPP-BR-5 | Commission/fee value comes from server (`menus/me/plans` returns `cookNetPaise`); client never computes it (Q5). |
| COKAPP-BR-6 | Menu publish locks days whose orders are already CONFIRMED (server returns `lockedDays`). |
| COKAPP-BR-7 | Every label ≤ 3 words, icon + text; every string in i18n file; numbers as digits, not words. |
| COKAPP-BR-8 | Destructive/irreversible actions (I can't cook, publish, price change) use a 2-step confirm with large Yes/No and plain consequence. |

## 4. Client state & storage
| Data | Where | Lifetime | Notes |
|------|-------|----------|-------|
| Access JWT | memory | tab | refresh via httpOnly cookie (UQ-05) |
| Locale | localStorage `dabba.locale` | persistent | |
| Onboarding draft (non-sensitive fields) | localStorage `dabba.cook.onboarding` | until submitted | ID/bank fields NOT stored locally |
| Menu editor draft | memory + sessionStorage | until publish | warn on leave with unsaved changes |
| Today's board | query cache, polled 60 s; last good copy in sessionStorage | day | shows "Last updated hh:mm" if offline |
| Photo uploads | in-memory Blob until upload completes | request | compressed client-side to ≤ 1 MB |
Logout clears all except locale.

## 5. Screens & routes
Bottom nav (icon + label): Today · Menu · Capacity · Earnings · More. "I can't cook" is a persistent big button on Today and Capacity.

| Route | Purpose | Data shown | Actions | Endpoints (`/api/v1/…`) | Empty / Loading / Error |
|-------|---------|-----------|---------|-------------------------|-------------------------|
| `/login`, `/login/verify` | OTP | — | Send, Verify | ⇢ `POST identity/otp/request`, `POST identity/otp/verify` | big inline errors |
| `/onboarding/:step` | Wizard (10 steps) | progress dots | Next, Back, Save, Submit | → `GET cooks/me`; ⇢ `POST cooks/onboarding`, `PATCH cooks/me`, `POST cooks/me/documents`, `POST cooks/me/submit-verification` | Upload fail → Retry on that photo only |
| `/status` | Verification status | status, ops note, checklist | Fix items | → `GET cooks/me` | Pending: "We'll call you in 2 days" (copy from server) |
| `/` (Today) | Today's board | total, group counts (Veg n, Jain n, No-peanut n …), pickup time, order cards (seat first name, diet, allergen chips, note, status), reallocated-in badge | Start cooking (all), Ready (all), per-order Ready, I can't cook | → `GET orders/cook/board?date=today`; ⇢ `POST orders/cook/board/:date/status`, `PATCH orders/:orderId/prep-status` | Empty: "No meals today" + next cooking day; Skeleton counts; Error: big Retry + last saved board |
| `/tomorrow` | Preview | same as board + "May change till <cutoff>" / "Final" | — | → `GET orders/cook/board?date=tomorrow` | — |
| `/menu` | Weekly menu | week selector, Mon–Fri dish cards, publish state, locked days | Pick dish, copy last week, publish | → `GET menus/me/weeks/:weekStart`, `GET menus/me/items`; ⇢ `PUT menus/me/weeks/:weekStart`, `POST menus/me/weeks/:weekStart/copy-from-previous`, `POST menus/me/weeks/:weekStart/publish` | Empty library → "Add your first dish" |
| `/menu/dishes/:itemId?` | Dish editor | photo, name, description, diet, allergen icons | Save, archive | ⇢ `POST menus/me/items`, `PATCH menus/me/items/:itemId`, `DELETE menus/me/items/:itemId` | Archive blocked if on published week (`ITEM_IN_USE`) |
| `/prices` | Plan prices | each plan: price, "you get" net, effective date for changes | Change price | → `GET menus/me/plans`; ⇢ `PATCH menus/me/plans/:planId` | Confirm screen shows old → new and effective date |
| `/capacity` | Capacity calendar | default/day, per-date max + booked, holidays, unavailable days | Set default, set day, I can't cook | → `GET capacity/me?from&to`; ⇢ `PUT capacity/me/default`, `PUT capacity/me/days/:date` | `CAPACITY_BELOW_ALLOCATED` → "12 meals already booked. You can't go below 12." |
| `/unavailable` | I can't cook (3 steps) | 1 dates 2 reason icons 3 consequence preview | Confirm, Cancel | ⇢ `POST cooks/me/unavailability/preview`, `POST cooks/me/unavailability` (Idempotency-Key) | Preview fail → cannot confirm offline; show ops phone "Call Dabba" |
| `/unavailable/list` | My declared days off | ranges, status of replacement (Covered n/m) | Cancel future range | → `GET cooks/me/unavailability`; ⇢ `DELETE cooks/me/unavailability/:id` | Cancel allowed only if server says `cancellable` (UQ-08) |
| `/earnings` | This week + history | meals delivered, earned, fee, adjustments (e.g. compensation charged — Q9), next payout date | Open payout | → `GET ledger/cook/earnings?from&to`, `GET ledger/cook/payouts` | Empty: "No earnings yet" |
| `/earnings/payouts/:payoutId` | Weekly statement | line items per day/meal, deductions with reason | Download PDF/CSV | → `GET ledger/cook/payouts/:payoutId` | — |
| `/inbox` | Notifications | — | Mark read | → `GET notifications/inbox`; ⇢ `POST notifications/inbox/:id/read` | — |
| `/more` | Profile, language, help, logout | — | Switch language, call ops | → `GET cooks/me`; ⇢ `PATCH cooks/me`, `POST identity/logout` | — |

Unavailability consequence copy (example, en): "**12 meals** on **Wed 18 Dec** • Dabba will find another cook • You won't be paid for these • Confirm?" Big buttons: "Yes, I can't cook" (danger) / "No, go back".

## 6. Service interface (client modules)
| Export | Signature |
|--------|-----------|
| `t(key, vars)` | i18n lookup (ICU) |
| `useBoard(date)` | `{ totals, groups: {label, count, icon}[], orders, lastUpdatedAt }` |
| `speak(text)` | optional read-aloud wrapper, no-op if unsupported |

## 7. Events / notifications consumed
New orders for tomorrow (at cutoff), late skip for today ("1 meal less today"), reallocated-in order ("2 extra meals from Dabba today" with allergen notes), unavailability received + coverage status, verification result, price change effective, payout sent, complaint attributed to kitchen (with evidence summary).

## 8. Validations
| Field | Rule |
|-------|------|
| Dish name | 2–40 chars |
| Description | ≤ 120 chars |
| Allergens | from fixed enum (peanut, tree nut, dairy, gluten, soy, sesame, egg, shellfish, mustard) |
| Price | integer rupees in UI → paise; min/max from server policy (UQ-09) |
| Capacity | integer 0–200; ≥ allocated |
| Unavailability | from ≥ today; to ≥ from; ≤ 30 days; reason required |
| Photos | jpeg/png, ≤ 1 MB after compression |
| Service radius | 1–10 km or ≥ 1 pincode |

## 9. Error handling
| Code | HTTP | UI (short, icon) |
|------|------|------------------|
| `CAPACITY_BELOW_ALLOCATED` | 409 | "Already booked: N" |
| `MENU_DAY_LOCKED` | 409 | lock icon "Orders confirmed — can't change" |
| `ITEM_IN_USE` | 409 | "Used in menu this week" |
| `INVALID_TRANSITION` | 409 | refetch board |
| `COOK_NOT_VERIFIED` | 403 | redirect `/status` |
| `VALIDATION_FAILED` | 400 | field message |
| Network | — | "No internet. Try again." + Retry; board shows last saved copy |

## 10. Permissions (what the cook may see)
| Data | Visible | Notes |
|------|---------|-------|
| Customer/seat first name | ✓ | NFR-03 |
| Diet tag, allergens, seat note | ✓ | required for safety |
| Customer phone, address, surname | ✗ | never |
| Rider name + pickup time | ✓ | for handover |
| Other cooks' data, ratings breakdown | ✗ | own rating + count only |
| Complaint evidence | own attributed complaints, summary only | |
| Commission %, payouts | own only | |

## 11. Edge cases
- Cook declares "I can't cook" for today after Preparing started → preview says meals will be moved if possible; already-prepared orders flagged to ops (server decides).
- Late skip arrives after cook started cooking → board count drops, item shows "Skipped" (strikethrough + text), inbox note (Q3 compensation shown if policy > 0).
- Reallocated-in order mid-morning → card highlighted "New" with allergen warnings; aria-live polite announcement.
- Capacity lowered on a day where orders exist → blocked at allocated.
- Menu published after customers subscribed → locked days unchanged.
- Shared phone: another person logs in → logout clears board cache.
- Very long allergen list → card wraps, never truncates allergen chips.
- Device without speech synthesis → read-aloud button hidden.

## 12. Acceptance criteria
- COKAPP-AC-1 Given today's board with 10 Veg, 3 Jain, 2 No-peanut orders, Then group tiles show those counts and each No-peanut card shows a danger "No peanut" chip at top.
- COKAPP-AC-2 Given I can't cook for tomorrow with 12 booked meals, When preview loads, Then the consequence screen states 12 meals, replacement by Dabba, and no pay for those meals before the confirm button is enabled.
- COKAPP-AC-3 Given 12 meals allocated on a date, When cook sets capacity to 10, Then the stepper stops at 12 and any server `CAPACITY_BELOW_ALLOCATED` shows "Already booked: 12".
- COKAPP-AC-4 Given a price change, When confirmed, Then the screen shows the effective date returned by the server and existing customers' price is labelled unchanged.
- COKAPP-AC-5 Given any interactive element, Then its target is ≥ 56×56 px and it has icon + text.
- COKAPP-AC-6 Given locale `hi`, Then all visible strings come from `hi.json` (no hard-coded English except brand name).
- COKAPP-AC-7 Given board data contains customer phone/address fields (should not), Then the UI never renders them (defence in depth) — and API contract test asserts they're absent.

## New open questions (not yet in open-questions.md)
- UQ-08 Can a cook cancel a declared unavailability after replacements are already allocated? Until when?
- UQ-09 Min/max price bounds per meal (to stop typos such as ₹1,000 instead of ₹100)?
