# Growth — Test Cases
Spec: `docs/specs/growth.md`. Policies seeded with Q6/Q7 defaults (rewards 0, trial.meals 1) unless stated. **P0** = mandatory automated.

| ID | Type | Requirement/AC | Scenario | Preconditions | Steps | Expected |
|---|---|---|---|---|---|---|
| GRO-T-01 **P0** | integration | CUS-12 | New user eligible | Verified phone, no subs, unseen device/address | POST eligibility | `eligible=true, trialMeals=1` |
| GRO-T-02 **P0** | integration | GRO-BR-1 | Same phone blocked | U already claimed an ACTIVE trial | U checks again | `PRIOR_SUBSCRIPTION` or `PHONE_USED`; claim → 403 TRIAL_NOT_ELIGIBLE |
| GRO-T-03 **P0** | integration | GRO-AC-1, T13 | Same device, new phone | U1 claimed with device D | U2 eligibility with D | `DEVICE_USED` |
| GRO-T-04 **P0** | integration | GRO-BR-1 | Same address hash, different formatting | U1 claimed "Flat 4, Sai Heights, 411001" | U2 with "flat 4 sai heights 411001" | `ADDRESS_USED` (normalised hash) |
| GRO-T-05 **P0** | integration | GRO-BR-1 | Same payment instrument | U1 claimed with instrument token X | U2 with token X | `PAYMENT_USED` |
| GRO-T-06 | integration | GRO-BR-3 | Instrument required by policy | `trial.require_payment_instrument=true` | Eligibility without token | `INSTRUMENT_REQUIRED` |
| GRO-T-07 | negative | GRO-BR-2 | Unverified phone | phoneVerified=false | Eligibility | `PHONE_UNVERIFIED` |
| GRO-T-08 **P0** | integration | GRO-AC-2 | [concurrency] Concurrent claims sharing a key | U1, U2 same device | claimTrial in parallel | One ACTIVE claim; other TRIAL_NOT_ELIGIBLE (unique violation mapped, not 500); no orphan keys |
| GRO-T-09 | integration | GRO-BR-5 | Claim inside subscribe tx rolls back | Subscribe fails CAPACITY_UNAVAILABLE after claim | Subscribe trial | No trial_claims / keys persisted; user still eligible |
| GRO-T-10 | integration | GRO-FR-3 | Ops void frees keys | Claimed trial | POST void reason | Claim VOID, keys inactive, audit row; user eligible again; second void → 409 ALREADY_VOID |
| GRO-T-11 | integration | Q7 | Trial count from policy | `trial.meals=3` | Subscribe trial | 3 seat-days scheduled |
| GRO-T-12 **P0** | security | GRO-AC-7, NFR-03 | No raw PII stored | After claims | Inspect growth tables | Only 64-char hex hashes; no phone/address/fingerprint text |
| GRO-T-13 | security | §9 | Eligibility doesn't leak other user | Blocked by U1's device | Response | Only reason kind; no user id/name |
| GRO-T-14 | negative | §8 | Address not owned | Stranger's addressId | Eligibility | 422 ADDRESS_NOT_OWNED |
| GRO-T-15 | unit | GRO-FR-4 | Referral code format & uniqueness | — | Create 10k codes | All match `^[A-HJ-NP-Z2-9]{8}$`, unique; GET twice returns same code |
| GRO-T-16 **P0** | integration | CUS-13 | Apply valid code | Referee new, no paid sub | POST apply | 201 PENDING; referrer REFERRAL_JOINED |
| GRO-T-17 **P0** | negative | GRO-BR-7 | Own code | — | Apply own code | 422 SELF_REFERRAL |
| GRO-T-18 | negative | GRO-BR-7 | Second code | Already referred | Apply another | 409 ALREADY_REFERRED |
| GRO-T-19 | negative | GRO-BR-7 | Existing paying customer | Has prior paid subscription | Apply | 422 NOT_NEW_CUSTOMER |
| GRO-T-20 | negative | §8 | Unknown / malformed code | — | Apply "ZZZZZZZZ", "abc" | 404 CODE_NOT_FOUND; 400 VALIDATION_ERROR |
| GRO-T-21 **P0** | integration | GRO-AC-3, Q6 | Qualify with default zero rewards | PENDING referral | `order.delivered` funding prepaid for referee | QUALIFIED; 2 reward rows ZERO; no ledger txn; no reward notify |
| GRO-T-22 **P0** | integration | GRO-AC-4, FIN-05 | Qualify with configured rewards | referrer 5000, referee 2000 | Deliver first paid meal | 2 ledger txns: Dr platform:referral_expense / Cr customer:{x}:credit; each balanced; rows POSTED with policy_version |
| GRO-T-23 **P0** | edge | GRO-BR-9 | Replayed delivered event | After T-22 | Replay event; second delivered order | No new rewards; ledger idempotency holds |
| GRO-T-24 **P0** | integration | GRO-AC-6 | Trial delivery doesn't qualify | Referee's first delivered is trial | Event funding trial | Stays PENDING |
| GRO-T-25 **P0** | integration | GRO-AC-5, GRO-BR-8 | Self-referral via shared device | Referee device = referrer device | Qualify | REJECTED SELF_REFERRAL; no rewards |
| GRO-T-26 | integration | GRO-BR-10 | Policy changes between apply and qualify | Apply at 0; policy → 3000 | Qualify | Rewards 3000 (qualification-time value) |
| GRO-T-27 | integration | GRO-BR-10, Q6 | Referrer cap | `referral.referrer_max_rewards=1`, 2 referees qualify | — | 2nd referrer reward amount 0 reason CAP_REACHED; referee rewards unaffected |
| GRO-T-28 | integration | GRO-FR-8 | Reward history | Mixed rewards | GET /growth/rewards | Own rows only, newest first, paginated |
| GRO-T-29 | integration | FIN-09 | Finance reverses reward | POSTED reward | POST reverse | ledger.reverse called; status REVERSED; audit; non-finance admin → 403 |
| GRO-T-30 **P0** | security | §10 | AuthZ | Cook / rider / ops-only admin | Call customer endpoints; ops calls reverse | 403 |
| GRO-T-31 | security | §8 | Rate limit code enumeration | — | 6 applies in 1 h | 6th → 429 RATE_LIMITED |
| GRO-T-32 | integration | GRO-Q5 | Abuse alert | 3 blocked attempts on same device hash in 24 h | Eligibility ×3 | One TRIAL_ABUSE_SUSPECTED alert (deduped) |
