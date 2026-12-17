# Open Questions

Status: OPEN unless noted. Every placeholder default lives in the `policies` table (versioned, editable by admin) — not in code. Defaults are chosen to be conservative and reversible; none should be treated as agreed business rules.

| ID | Question | Evidence | Placeholder default (policy key) | Impact if wrong | Owner |
|----|----------|----------|-----------------------------|-----------------|-------|
| Q1 | Launch scale: 50 or 2,000 subscribers? 15 cooks? | T18 — founder and ops disagree | Architecture sized for 2,000 subs / 100 cooks / 50 riders per city. No cost to running at 50. | Infra cost, rider count, payout batch size | Aniruddha + Rahul |
| Q2 | Skip / pause / address-change cutoff? Different for "fever" emergencies? | T3, T4 | `cutoff.change_hours_before_delivery_day = 14` (i.e. 22:00 previous day for lunch). Late skip allowed until `cutoff.late_skip_until = 07:00` same day, customer not charged (T5). | Cook ingredient waste vs churn | Rahul + Aniruddha |
| Q3 | Who bears the cost of a late skip (ingredients already bought)? | T4 "then who pays for the sabzi" | `late_skip.cook_compensation_pct = 0` (platform absorbs nothing, cook absorbs). Flagged. | Cook retention | Aniruddha |
| Q4 | How is the advance adjusted? Refund unused balance at period end, or roll over as credit? Cancellation refund? | T2, T5 | Unused meals → customer credit (rolls over); cash refund on request/cancellation via finance approval. `balance.period_end_action = credit`. | Cash flow, compliance | Shatakshi |
| Q5 | Commission model: % of meal price, flat per meal, tiered? GST treatment? | T12 "commission on every meal" | `commission.percent = 15`, `commission.flat_paise = 0`. GST not modelled (Q11). | Revenue, cook earnings | Aniruddha + Shatakshi |
| Q6 | Referral reward: who gets what, when (after first paid meal?), caps? | T12 "we haven't decided" | Disabled amount: `referral.referrer_reward_paise = 0`, `referral.referee_reward_paise = 0`, trigger `first_paid_delivery`. Tracking works; payouts zero until decided. | Growth spend | Aniruddha |
| Q7 | Free trial: how many meals, which customers eligible, who pays the cook for trial meals? | T12, T13 | `trial.meals = 1` per verified phone; identity key = phone + device fingerprint + delivery address hash + payment instrument hash (any match blocks). Cook paid full price; cost booked to `platform:trial_expense`. | Abuse, cook economics | Aniruddha + Shatakshi |
| Q8 | Compensation amounts for late / wrong / missing meal; late threshold? | T14 | Missing: 100% meal price as credit. Wrong (allergen breach): 100% + escalate. Wrong (other): 50%. Late > `sla.late_minutes = 30` past promised slot: 25%. All as credit, not cash. | Cost, fairness | Aniruddha + Rahul |
| Q9 | Who bears compensation when kitchen vs rider dispute? | T14, Mitul 03:49 | Attribution from timestamps: `ready_at` vs `pickup_slot`, `picked_at` vs slot, `delivered_at` vs promise. At-fault party's payable debited per `compensation.charge_party = true`; unresolved/ambiguous → platform absorbs, ops reviews. Rider payment model itself is unknown (Q14). | Trust with cooks/riders | Rahul + Mitul |
| Q10 | Replacement cook priority: same price only? Closest? Same cuisine? Customer opt-in to replacement? Price difference — who pays? | T9 | Hard filters: available, capacity, serves address, allergen/Jain compatible. Rank by fairness score. Customer billed original price; replacement cook paid **their own** price; difference booked to `platform:replacement_subsidy`. Customer may opt out (→ skip, no charge). | Customer trust, margin | Aniruddha + Rahul |
| Q11 | Taxes (GST on commission / food), invoicing requirements? | — | Not modelled; ledger accounts extensible. | Compliance | Shatakshi |
| Q12 | Working-day definition: Mon–Fri? Mon–Sat? Public holidays? Lunch delivery window? | T8 | Mon–Fri, holiday calendar editable by ops; delivery window 12:00–13:30; pickup window 10:30–11:30. | Meal counts, SLAs | Rahul |
| Q13 | Shared subscription billing: one payer or split? Member-level consumption and refunds? | T6 | One payer (owner) per subscription; each member is a "seat" with own preferences and per-day address; consumption tracked per seat; refunds/credits go to payer. | Disputes in flats | Aniruddha |
| Q14 | Rider employment/payment model (salaried, per drop)? Do riders bear compensation cost? | T11, T14 | Riders not paid via platform ledger in MVP; rider-fault compensation booked to `platform:rider_fault_expense` for ops follow-up. | Payout scope | Mitul |
| Q15 | Container deposit? Charge for lost boxes? | T11 | Tracking only; no deposit. `container.missing_after_days = 3` raises alert. | Box loss | Mitul + Shatakshi |
| Q16 | Cook price change: effective when? | T10 | Applies to new subscriptions and next renewal; active periods locked at subscription price. | Billing disputes | Aniruddha |
| Q17 | Cook verification requirements (FSSAI registration, kitchen inspection, ID)? | — | Ops checklist: ID proof, FSSAI number (optional field), kitchen photos; manual approve. | Food safety, legal | Rahul |
| Q18 | Payment gateway (Razorpay? UPI autopay?) and payout rails | — | Gateway adapter interface + mock implementation; webhook-style confirmation with idempotency. | Integration time | Shatakshi |
| Q19 | Delivery proof requirement: OTP, photo, signature? Reception-only drops? | T11 | Proof type per address: `customer_otp` default, `reception_handover` (recipient name + photo ref) for reception-only offices. | Dispute resolution | Mitul |
| Q20 | Fair allocation weights and new-cook boost duration | T15 | Score = 0.35 rating(Bayesian, prior 4.0, m=10) + 0.25 reliability + 0.2 proximity + 0.1 headroom + 0.1 new-cook boost (first 30 days or < 20 ratings). | Cook satisfaction | Aniruddha |
| Q21 | Can riders/cooks/customers be the same person? Multi-city at launch? | — | One role per account; single city (Pune assumed? unknown) with city field. | Data model | Aniruddha |

## Finance & support (from docs/specs/ledger.md, support.md)

| ID | Question | Placeholder default |
|----|----------|---------------------|
| LQ-1 | Replacement orders: commission on replacement cook's price or customer's original? Cheaper replacement → platform gain? | Cook's own price; difference to platform |
| LQ-2 | Commission on trial meals? | None |
| LQ-3 | Meal paid from prepaid first, then credit? Can credit pay meals? | Prepaid first, then credit |
| LQ-4 | Payout run day / period end? | `payout.run_weekday=TUE`, `payout.period_end_weekday=SUN` |
| LQ-5 | Cook negative payable after kitchen-fault costs? | Carry forward, no cap |
| LQ-6 | Refund limits; two-approver threshold? | ₹1L cap, one approver |
| SQ-1 | Rating window; editable? | 7 days; not editable |
| SQ-2 | Complaint window, attribution grace, short-notice reallocation? | 24 h, 10 min, 2 h before pickup slot |
| SQ-3 | Compensation for "missing" when never charged? | 0 |
| SQ-4 | Compensation for `quality` / `other`? | 0% |
| SQ-5 | Ops goodwill override of amount? Cook dispute? | No; cook read-only |
| SQ-6 | Stacking cap; repeat kitchen-fault alert threshold? | Highest % only; 3 faults / 7 days |

Policy key names: Q8 → `compensation.<type>_pct`; Q20 → `ranking.rating_prior_c`, `ranking.rating_prior_m`, `ranking.weights.*`.

## DevOps (from docs/specs/devops.md §11)

| ID | Question | Placeholder default |
|----|----------|---------------------|
| DQ1 | Hosting provider + secret manager? | Provider-agnostic Docker images; env-injected secrets |
| DQ2 | Uptime/paging tool; on-call among 3-person ops team? | Ops alerts table + log-based alerts |
| DQ3 | RPO ≤ 5 min / RTO ≤ 2 h acceptable to finance? | Assumed yes |
| DQ4 | Deploy freeze during lunch window 10:00–14:00 IST? | Freeze assumed |
| DQ5 | PgBouncer in prod? (transaction mode breaks session advisory locks) | Jobs/migrations use `DATABASE_DIRECT_URL` |
| DQ6 | Log retention, PII/data-residency (DPDP Act)? | 30 days, India region, PII redacted |

## Answered
_None yet._

## Security-derived (docs/specs/security-addendum.md)

| ID | Question | Placeholder |
|----|----------|-------------|
| SQ-SEC-1 | Dual approval for admin scope grants? | Same-scope grantor only |
| SQ-SEC-2 | Finance dual-approval threshold and daily manual-credit cap? | ₹2,000 / ₹20,000 |
| SQ-SEC-3 | "Not received" window after delivery? | 2 h |
| SQ-SEC-4 | Is requiring a payment instrument for free trial acceptable to growth? | Required |
