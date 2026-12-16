# UI System — Specification
Requirements covered: NFR-07, NFR-08, RID-06 (sync status UI), CUS-08 (deadline display)
Open questions touched: Q12 (time window display), new UQ-01..UQ-03 (see end)
Package: `packages/ui` (CSS variables + React components). No CSS framework (architecture.md Stack).

## 1. Purpose
One shared, brand-neutral, warm visual language for the four apps (customer, cook, rider, admin), accessible to WCAG 2.1 AA, with a large-target "simple" density for cook and rider apps.

## 2. Design principles
| # | Principle | Applies to |
|---|-----------|-----------|
| P1 | Warm, homely, calm — cream backgrounds, terracotta primary, turmeric accent. No imitation of any third-party brand. | all |
| P2 | State is never colour-only: every status = icon + text label + colour. | all |
| P3 | Money always rendered from integer paise via `formatINR(paise)` → `₹1,234.50`; never float math in UI. | all |
| P4 | Times always shown in Asia/Kolkata with explicit day: "Cut-off: Tue 22:00". | all |
| P5 | Deadlines come from the server (policy-driven); UI never hard-codes cutoffs. | customer, cook |
| P6 | One primary action per screen. | customer, cook, rider |

## 3. Design tokens
### 3.1 Colour (CSS variables, `--dabba-*`)
| Token | Hex | Use |
|-------|-----|-----|
| `bg` | `#FFF9F2` | page background (cream) |
| `surface` | `#FFFFFF` | cards, sheets |
| `surface-alt` | `#FBEFE0` | grouped sections, table stripes |
| `text` | `#2B1D14` | body text |
| `text-muted` | `#6B5545` | secondary text, captions |
| `primary` | `#B4441B` | primary buttons, links (terracotta) |
| `primary-strong` | `#93360F` | hover/pressed |
| `accent` | `#E9A23B` | highlights, badges (turmeric), dark text only |
| `success` / `success-bg` | `#2E6B30` / `#E7F3E8` | delivered, synced, veg marker |
| `warning-text` / `warning-bg` | `#7A4E00` / `#FFF1D6` | pending, deadline near |
| `danger` / `danger-text` / `danger-bg` | `#B3261E` / `#8C1D18` / `#FDECEA` | errors, allergen, failed |
| `info` / `info-text` / `info-bg` | `#1E5A8A` / `#1B4F78` / `#E6F0F8` | info, focus ring |
| `conflict-text` / `conflict-bg` | `#4A3B8C` / `#EEEBFA` | rider sync conflict |
| `border` | `#8C7462` | input/control borders (≥3:1 non-text) |
| `divider` | `#E3D3C1` | decorative dividers only (not control boundaries) |

### 3.2 Contrast-checked pairs (WCAG 2.1 relative luminance; AA = 4.5 text, 3.0 large text/UI)
| Foreground | Background | Ratio | Allowed use |
|-----------|-----------|-------|-------------|
| text `#2B1D14` | bg `#FFF9F2` | 15.59 | body |
| text `#2B1D14` | surface-alt `#FBEFE0` | 14.38 | body |
| text-muted `#6B5545` | bg `#FFF9F2` | 6.67 | secondary text |
| text-muted `#6B5545` | surface-alt `#FBEFE0` | 6.15 | secondary text |
| white | primary `#B4441B` | 5.55 | button label |
| white | primary-strong `#93360F` | 7.57 | pressed button |
| primary `#B4441B` | bg `#FFF9F2` | 5.31 | links |
| text `#2B1D14` | accent `#E9A23B` | 7.52 | badge (never white on accent) |
| white | success `#2E6B30` | 6.44 | success button |
| success `#2E6B30` | bg `#FFF9F2` | 6.16 | success text |
| `#205C25` | success-bg `#E7F3E8` | 7.02 | Synced / Delivered chip |
| warning-text `#7A4E00` | warning-bg `#FFF1D6` | 6.45 | Pending chip, deadline banner |
| white | danger `#B3261E` | 6.54 | destructive button |
| danger-text `#8C1D18` | danger-bg `#FDECEA` | 7.97 | Failed chip, allergen warning |
| info-text `#1B4F78` | info-bg `#E6F0F8` | 7.46 | info banner |
| conflict-text `#4A3B8C` | conflict-bg `#EEEBFA` | 7.80 | Conflict chip |
| border `#8C7462` | bg `#FFF9F2` / white | 4.19 / 4.38 | control borders (≥3.0) |
| info `#1E5A8A` (focus ring) | bg / surface-alt | 6.96 / 6.42 | focus indicator (≥3.0) |

Rule: any new pair must be added to this table with a computed ratio before use (lint test `UI-T-01`).

### 3.3 Typography
Font stack: `"Noto Sans", "Noto Sans Devanagari", system-ui, sans-serif` (Devanagari-ready for Hindi/Marathi). Numerals tabular in tables/money.
| Token | Size / line-height | Weight | Use |
|-------|-------------------|--------|-----|
| `display` | 32/40 | 700 | dashboard KPI, rider big counts |
| `h1` | 24/32 | 700 | screen title |
| `h2` | 20/28 | 600 | section |
| `h3` | 18/24 | 600 | card title |
| `body` | 16/24 | 400 | default (min body size in all apps) |
| `body-lg` | 18/28 | 500 | cook + rider default body |
| `label` | 14/20 | 600 | form labels, chips |
| `caption` | 13/18 | 400 | metadata only; never for actions or deadlines |
Text must reflow at 200% zoom without loss (WCAG 1.4.4/1.4.10).

### 3.4 Spacing, radii, elevation
| Spacing token | px | | Radius token | px |
|---|---|---|---|---|
| `s-1` | 4 | | `r-sm` | 6 (chips, inputs) |
| `s-2` | 8 | | `r-md` | 10 (buttons) |
| `s-3` | 12 | | `r-lg` | 16 (cards, sheets) |
| `s-4` | 16 | | `r-pill` | 999 (badges) |
| `s-5` | 24 | | | |
| `s-6` | 32 | | Elevation `e-1` | `0 1px 2px rgba(43,29,20,.12)` |
| `s-7` | 48 | | Elevation `e-2` | `0 4px 12px rgba(43,29,20,.16)` |

### 3.5 Density modes
| Mode | Apps | Min target | Body | Button height |
|------|------|-----------|------|---------------|
| `standard` | customer, admin | 44×44 px | 16 | 44 |
| `simple` | cook, rider | 56×56 px | 18 | 56 (primary 64) |
| `compact` | admin tables only | 44 px row action hit area (visual row may be 36 with padded hit area) | 14 | 36 visual / 44 hit |

## 4. Core components (`packages/ui`)
| Component | Notes / a11y contract |
|-----------|----------------------|
| `Button` (primary, secondary, ghost, danger; sizes md/lg/xl) | native `<button>`; `aria-busy` while loading; disabled state keeps 3:1 text |
| `BigActionButton` | icon above label, full-width, `simple` density; used by cook/rider |
| `IconLabel` | icon + text always together; icon `aria-hidden` |
| `TextField`, `PhoneField`, `OtpField` | visible `<label>`; error via `aria-describedby`; OTP = single input `autocomplete="one-time-code"` `inputmode="numeric"` |
| `Select`, `Checkbox`, `Radio`, `Toggle`, `Stepper` (±) | Stepper for counts (capacity, containers), buttons ≥ target size |
| `DateStrip`, `Calendar` | keyboard arrow navigation; each day cell has accessible name with status ("Wed 18 Dec, skipped") |
| `DeadlineBadge` | renders server `deadlineAt` as "Change by Tue 22:00" + relative ("in 3h"); warning style < 2h; locked style after |
| `StatusChip` | variants: scheduled, confirmed, preparing, ready, picked_up, delivered, skipped, reallocating, unfulfilled, delivery_failed, cancelled; icon+text |
| `SyncBadge` | Pending / Synced / Conflict / Failed (rider) — icon+text+colour |
| `SyncBar` | global, `role="status"` `aria-live="polite"`; failures/conflicts use `aria-live="assertive"` once |
| `DietTag` | Veg (green square-dot), Jain, allergen chips; text label always present |
| `AllergenWarning` | danger style, `role="alert"` when first rendered on cook board |
| `Money` | `paise` prop only; tabular numerals |
| `Card`, `ListItem`, `Sheet` (bottom sheet), `Dialog` | Dialog: focus trap, `Esc` closes, returns focus |
| `ConfirmDialog` | states consequence in plain text before destructive actions |
| `Toast` | `aria-live="polite"`; never the only place an error appears |
| `EmptyState`, `Skeleton`, `ErrorState` (with Retry) | every data screen uses all three |
| `OfflineBanner` | shown when `navigator.onLine=false` or last request failed with network error |
| `DataTable` (admin) | sortable headers `aria-sort`; sticky header; pagination |
| `KpiTile` (admin) | value + label + delta; links to filtered list |
| `Tabs`, `BottomNav` (mobile), `SideNav` (admin) | `BottomNav` max 5 items, icon + label |

## 5. Accessibility rules (WCAG 2.1 AA)
| ID | Rule |
|----|------|
| A11Y-01 | Touch/click targets ≥ 44×44 px (cook/rider ≥ 56). Spacing ≥ 8 px between adjacent targets. |
| A11Y-02 | Visible focus: 3 px `info` outline + 2 px offset on every focusable; never `outline:none` without replacement. |
| A11Y-03 | All status conveyed by text + icon, not colour alone (1.4.1). |
| A11Y-04 | `aria-live="polite"` on rider `SyncBar`, customer today tracker status, admin exception queue count; `assertive` only for new conflicts/failures and allergen breaches. |
| A11Y-05 | Every form control has a programmatic label; errors announced and linked via `aria-describedby`. |
| A11Y-06 | Semantic landmarks (`header`, `nav`, `main`); one `h1` per screen; route change moves focus to `h1` and updates `document.title`. |
| A11Y-07 | Respect `prefers-reduced-motion`; no auto-advancing content. |
| A11Y-08 | Images/photos have alt text; decorative icons `aria-hidden`. |
| A11Y-09 | Time limits: OTP resend timer is informational; no session timeout without warning (admin: 2-min warning dialog). |
| A11Y-10 | Language: `lang` attribute set from locale; strings externalised (`i18n/<locale>.json`), ICU plurals, no string concatenation. |
| A11Y-11 | Automated axe check in component tests; zero serious/critical violations. |

## 6. Responsive breakpoints
| Name | Min width | Layout |
|------|-----------|--------|
| `xs` | 0 | single column, BottomNav (customer/cook/rider primary target 360 px) |
| `sm` | 480 | single column, wider cards |
| `md` | 768 | two-column where useful (customer cook profile) |
| `lg` | 1024 | admin minimum supported; SideNav |
| `xl` | 1440 | admin dashboard 4-column tile grid |
Admin below 1024 px shows read-only message "Use a larger screen for ops actions" except exception queue (UQ-03).

## 7. Copy tone
| Rule | Example |
|------|---------|
| Plain, warm, short; second person | "Your lunch is on the way" |
| Say the consequence before the action | "Skip Wed lunch? You won't be charged." |
| Deadlines are specific, not vague | "Change by Tue 22:00" not "in time" |
| Never blame the user; give the next step | "Couldn't send. We'll retry when you're online." |
| Cook/rider: ≤ 3 words per button, verb first, icon paired | "I can't cook", "Picked up", "Delivered" |
| Money always with ₹ and paise-accurate | "₹85.00 back as credit" |
| No jargon (ledger, payable, idempotent) in customer/cook/rider apps | "Earnings" not "payable" |
| Strings authored in English, structured for Hindi/Marathi (keys, ICU, no concatenation, allow +40% length) | — |

## 8. Acceptance criteria
- UI-AC-1 Given any colour pair used in components, When the contrast lint runs, Then all text pairs ≥ 4.5 and UI/large-text pairs ≥ 3.0.
- UI-AC-2 Given a cook/rider screen, When measured, Then every interactive element ≥ 56×56 px.
- UI-AC-3 Given keyboard-only use, When tabbing through any screen, Then focus is always visible and order follows visual order.
- UI-AC-4 Given a status chip, When rendered in greyscale, Then the status is still identifiable from icon + text.

## New open questions
- UQ-01 Which regional languages at launch (Hindi? Marathi?) — affects font subset and copy review.
- UQ-02 Is a dark mode required for rider (outdoor/basement) use?
- UQ-03 Do ops need to act from mobile (exception queue on phone)?
