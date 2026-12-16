# Growth — Specification
Requirements covered: CUS-12, CUS-13, FIN-05, NFR-02, NFR-03
Open questions touched: Q6, Q7, Q21 (+ new GRO-Q1..Q5 in §11)

## 1. Purpose
Free-trial eligibility with abuse prevention (pilot: one person took 4 trials, T13) and referrals: per-user codes, attribution, qualification, policy-driven rewards (default 0 — Q6) and reward history. Growth never decides amounts in code: all from policy.

## 2. Functional requirements
| ID | Requirement | Req |
|---|---|---|
| GRO-FR-1 | Check trial eligibility (read-only, with reason) for the current user + device + address (+ payment instrument hash if supplied). | CUS-12 |
| GRO-FR-2 | Claim trial atomically: record identity keys; any key already used by a trial → reject. Called by subscriptions inside the subscribe tx. | CUS-12, T13 |
| GRO-FR-3 | Ops: list trials, void a trial (audited) — e.g. platform-caused failure. | ADM-03 |
| GRO-FR-4 | Each customer has one referral code (lazy-created, unique, 8 chars). | CUS-13 |
| GRO-FR-5 | Apply a referral code (referee), only while referee has no prior paid subscription. | CUS-13 |
| GRO-FR-6 | Qualify referral on trigger `referral.trigger` (default `first_paid_delivery`) from `order.delivered` events. | CUS-13, Q6 |
| GRO-FR-7 | Rewards per policy at qualification time for referrer and referee; amount > 0 → ledger post; = 0 → history row only. | CUS-13, FIN-05 |
| GRO-FR-8 | Reward history for user; referral stats (invited, qualified, rewarded). | CUS-13 |

## 3. Business rules
| ID | Rule | Source |
|---|---|---|
| GRO-BR-1 | Trial identity keys: `phone` (verified phone hash), `device` (fingerprint hash), `address` (normalised address hash from identity), `payment` (instrument hash, when available). **Any** match with an existing non-void trial claim blocks. | Q7 |
| GRO-BR-2 | Trial meals = `trial.meals` (default 1); trial requires verified phone. Cook paid full price; cost → `platform:trial_expense` at delivery (ledger via orders `funding='trial'`). | Q7 |
| GRO-BR-3 | Payment-instrument key is checked/recorded only if provided; whether a mandate/₹1 verification is required for trial = `trial.require_payment_instrument` (default false, GRO-Q1). | Q7 |
| GRO-BR-4 | All keys stored as HMAC-SHA256 with server secret `GROWTH_HASH_PEPPER` — no raw PII in growth tables. | NFR-03 |
| GRO-BR-5 | A trial claim is consumed at claim time; skipped/unfulfilled trial meals don't restore it. Ops may void (keys freed) — GRO-Q2. | Q7 |
| GRO-BR-6 | Trial is blocked if user already has any prior subscription (paid or trial). | Q7 |
| GRO-BR-7 | Referral apply: code exists, not own, referee has no referral yet, `growth_customer_facts.first_paid_subscription_at IS NULL` for referee, within `referral.apply_window_days` of signup (default null = no limit, GRO-Q3). | Q6 |
| GRO-BR-8 | Self-referral guard: if referee and referrer share any identity key (GRO-BR-1 key set) → referral REJECTED (`SELF_REFERRAL`) at qualification. | Q6, Q7 |
| GRO-BR-9 | Qualification: first `order.delivered` with `funding='prepaid'` whose payer = referee (trial deliveries don't qualify). Exactly once per referral (conditional UPDATE `status='PENDING'`). | Q6 |
| GRO-BR-10 | Amounts: `referral.referrer_reward_paise`, `referral.referee_reward_paise` (default 0) read at qualification time and snapshotted on the reward row. Cap: `referral.referrer_max_rewards` (default null = uncapped; Q6 caps open). Over cap → row with amount 0, reason `CAP_REACHED`. | Q6 |
| GRO-BR-11 | Reward posting: `ledger.post({idempotencyKey:'referral:'+referralId+':'+beneficiary, kind:'referral_reward', entries:[{account:'platform:referral_expense', amountPaise:+a},{account:'customer:'+uid+':credit', amountPaise:-a}]})`. Rewards are credit, never cash (GRO-Q4). | FIN-05 |
| GRO-BR-12 | Corrections only by reversal (`ledger.reverse`) with audited ops action. | FIN-09 |

## 4. Data model
```sql
CREATE TABLE trial_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL,
  subscription_id uuid, status text NOT NULL CHECK (status IN ('ACTIVE','VOID')),
  void_reason text, voided_by uuid, created_at timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX one_active_trial_per_user ON trial_claims (user_id) WHERE status = 'ACTIVE';

CREATE TABLE trial_identity_keys (
  kind text NOT NULL CHECK (kind IN ('phone','device','address','payment')),
  key_hash text NOT NULL CHECK (length(key_hash) = 64),
  trial_id uuid NOT NULL REFERENCES trial_claims(id), active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX trial_key_unique ON trial_identity_keys (kind, key_hash) WHERE active;   -- race-proof block

CREATE TABLE referral_codes (
  user_id uuid PRIMARY KEY, code text NOT NULL UNIQUE CHECK (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  created_at timestamptz NOT NULL DEFAULT now());

CREATE TABLE referrals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_user_id uuid NOT NULL, referee_user_id uuid NOT NULL UNIQUE, code text NOT NULL,
  status text NOT NULL CHECK (status IN ('PENDING','QUALIFIED','REJECTED')),
  reject_reason text, qualifying_order_id uuid UNIQUE, qualified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), CHECK (referrer_user_id <> referee_user_id));
CREATE INDEX ON referrals (referrer_user_id, status);

CREATE TABLE referral_rewards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), referral_id uuid NOT NULL REFERENCES referrals(id),
  beneficiary_user_id uuid NOT NULL, role text NOT NULL CHECK (role IN ('referrer','referee')),
  amount_paise bigint NOT NULL CHECK (amount_paise >= 0), policy_version int NOT NULL,
  reason text, ledger_txn_id uuid, status text NOT NULL CHECK (status IN ('POSTED','ZERO','REVERSED')),
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (referral_id, role),
  CHECK ((amount_paise > 0) = (ledger_txn_id IS NOT NULL) OR status = 'REVERSED'));
CREATE INDEX ON referral_rewards (beneficiary_user_id, created_at);

-- projection fed by subscriptions events (replaces calls to subscriptions; docs/contracts.md cycle break)
CREATE TABLE growth_customer_facts (
  user_id uuid PRIMARY KEY, first_subscription_at timestamptz, first_paid_subscription_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now());
```

## 5. API
| Method | Path | Role | Request | Response | Errors |
|---|---|---|---|---|---|
| POST | /api/v1/growth/trial/eligibility | customer | `{deviceFingerprint, addressId, paymentInstrumentToken?}` | `{eligible, reason?:'PHONE_USED'|'DEVICE_USED'|'ADDRESS_USED'|'PAYMENT_USED'|'PRIOR_SUBSCRIPTION'|'PHONE_UNVERIFIED', trialMeals}` | ADDRESS_NOT_OWNED |
| GET | /api/v1/growth/referral-code | customer | — | `{code, shareUrl}` (lazy create) | — |
| POST | /api/v1/growth/referrals/apply | customer | `{code}` | 201 `{referralId, status:'PENDING'}` | CODE_NOT_FOUND, SELF_REFERRAL, ALREADY_REFERRED, NOT_NEW_CUSTOMER, APPLY_WINDOW_CLOSED |
| GET | /api/v1/growth/referrals | customer | — | `{asReferrer:[{refereeFirstName, status, createdAt}], asReferee?}` | — |
| GET | /api/v1/growth/rewards | customer | `?page` | `[{id, role, amountPaise, status, reason, createdAt}]` | — |
| GET | /api/v1/admin/growth/trials | admin(ops) | `?userId&from&to` | trials + matched keys kinds (no hashes) | — |
| POST | /api/v1/admin/growth/trials/:id/void | admin(ops) | `{reason}` | trial | NOT_FOUND, ALREADY_VOID |
| GET | /api/v1/admin/growth/referrals | admin(ops/finance) | `?status&referrerId` | paged | — |
| POST | /api/v1/admin/growth/rewards/:id/reverse | admin(finance) | `{reason}` | reward | ALREADY_REVERSED |

Trial claim itself happens through `POST /api/v1/subscriptions {trial:true}` (subscriptions spec).

## 6. Service interface
```ts
export type TrialBlockReason = 'PHONE_USED'|'DEVICE_USED'|'ADDRESS_USED'|'PAYMENT_USED'|'PRIOR_SUBSCRIPTION'|'PHONE_UNVERIFIED'|'INSTRUMENT_REQUIRED';
export interface TrialSignals { deviceFingerprint: string; addressId: string; paymentInstrumentToken?: string }
export function checkTrialEligibility(userId: string, s: TrialSignals, tx?: Tx): Promise<{ eligible: boolean; reason?: TrialBlockReason; trialMeals: number }>;
/** Inside caller's tx. Throws TRIAL_NOT_ELIGIBLE{reason}; unique-violation on a key maps to the same error. */
export function claimTrial(userId: string, s: TrialSignals, tx: Tx): Promise<{ trialId: string; trialMeals: number }>;
export function attachTrialSubscription(trialId: string, subscriptionId: string, tx: Tx): Promise<void>;
export function voidTrial(trialId: string, actor: { id: string; reason: string }): Promise<void>;
export function getOrCreateReferralCode(userId: string): Promise<string>;
export function applyReferralCode(refereeUserId: string, code: string): Promise<{ referralId: string }>;
/** after_commit handler of 'order.delivered'. Idempotent per order. */
export function onOrderDelivered(e: { orderId: string; payerUserId: string; cookId: string; deliveryDate: string;
  funding: 'prepaid'|'trial'; deliveredAt: string; chargeTxnId: string }, tx: Tx): Promise<void>;
/** in_tx handlers → upsert growth_customer_facts (GRO-BR-6/7 read this, not subscriptions). */
export function onSubscriptionCreated(e: { subscriptionId: string; ownerUserId: string; cookId: string; kind: 'paid'|'trial' }, tx: Tx): Promise<void>;
export function onSubscriptionActivated(e: { subscriptionId: string; ownerUserId: string; cookId: string; kind: 'paid'|'trial'; periodId: string }, tx: Tx): Promise<void>;
export function listRewards(userId: string, page?: number): Promise<RewardView[]>;
export function getCustomerGrowthSummary(userId: string): Promise<{ trial: { id: string; status: 'ACTIVE'|'VOID'; createdAt: string }|null;
  referral: { code: string|null; asReferee: { status: string }|null; referredCount: number; rewardsPaise: number } }>;   // ops customer 360
```

### 6.1 Dependencies
| Function | Purpose |
|---|---|
| `identity.getUser(userId)` → `{createdAt}` (phone always OTP-verified, so PHONE_UNVERIFIED never fires); `identity.getTrialIdentityKeys(userId)` → `{phone, deviceFpHashes, addressHashes}`; `identity.getAddress(addressId)` → `{userId, addressHash}`; `identity.hashDeviceFingerprint(raw)` — growth then HMACs with its pepper | GRO-BR-1/4 |
| `ledger.hashPaymentInstrument(token)` → hash (gateway adapter) | payment key |
| events `subscription.created` / `subscription.activated` → `growth_customer_facts` (**no calls to subscriptions**; cycle break) | GRO-BR-6/7 |
| `ledger.post(...)`, `ledger.reverse(txnId, {reason, actorId}, tx)` (key derived `reversal:{txnId}`) | rewards |
| `notifications.notify(userId, {type, title, body, entityType?, entityId?}, tx?)`; `notifications.raiseAlert(...)` | §7 |
| `policy.get(key, at)` + `policy.getVersioned(key, at)` → `{value, version}`, `audit.write(entry, tx)`, `clock.now`, `events.on` | — |

## 7. Events / notifications / alerts emitted
| Message | When | To |
|---|---|---|
| `growth.trial_claimed` | claim | ops metrics |
| alert `TRIAL_ABUSE_SUSPECTED` (medium) dedupe by key hash | ≥ `trial.abuse_alert_attempts` (default 3, GRO-Q5) blocked attempts sharing a key in 24 h | ops |
| notify `REFERRAL_JOINED` | code applied | referrer |
| notify `REFERRAL_REWARDED` (only amount > 0) | reward posted | beneficiary |
| `growth.referral_qualified` | qualified | ops metrics |

## 8. Validations
`code` uppercased, regex `^[A-HJ-NP-Z2-9]{8}$`; `deviceFingerprint` 16–256 chars; `addressId` uuid owned by caller; reasons 3–200 chars. Rate limit: eligibility 10/min/user, apply 5/hour/user (enumeration guard).

## 9. Error handling
| Code | HTTP |
|---|---|
| VALIDATION_ERROR | 400 |
| TRIAL_NOT_ELIGIBLE {reason} | 403 |
| FORBIDDEN | 403 |
| CODE_NOT_FOUND, NOT_FOUND | 404 |
| ALREADY_REFERRED, ALREADY_VOID, ALREADY_REVERSED | 409 |
| SELF_REFERRAL, NOT_NEW_CUSTOMER, APPLY_WINDOW_CLOSED, ADDRESS_NOT_OWNED | 422 |
| RATE_LIMITED | 429 |
Eligibility response never reveals which other user holds a key (only the kind).

## 10. Permissions
Customer endpoints: own data only (`req.user.id`). Admin trial list/void: scope `ops`; referral list: `ops` or `finance`; reward reverse: `finance`. All admin mutations audited. Cooks/riders: no access.

## 11. Edge cases
- Two concurrent trial claims with same device on different phones → partial unique index → exactly one succeeds.
- Flatmates at same address: second flatmate blocked (`ADDRESS_USED`) — intended per Q7 "any match blocks"; flagged GRO-Q2.
- Referral reward policy changed between apply and qualification → amount at qualification time (snapshot `policy_version`).
- `order.delivered` replayed → `qualifying_order_id UNIQUE` + ledger idempotency → one reward.
- Policy amounts 0 → rows status ZERO, no ledger txn, no notification.
- Referee's first paid delivery is UNFULFILLED/skipped → no event → stays PENDING.
- New open questions: **GRO-Q1** is a payment instrument mandatory for trial? **GRO-Q2** should platform-caused failed trial meals restore the trial; shared-address households? **GRO-Q3** referral apply window after signup? **GRO-Q4** referral rewards as credit only, or cash? expiry? **GRO-Q5** abuse alert threshold.

## 12. Acceptance criteria
- GRO-AC-1 Given user U1 claimed a trial with device D, When U2 (new phone) requests eligibility with device D, Then `eligible=false, reason=DEVICE_USED`.
- GRO-AC-2 Given two simultaneous claims sharing address hash, Then exactly one trial_claim ACTIVE and the other TRIAL_NOT_ELIGIBLE.
- GRO-AC-3 Given defaults (rewards 0), When referee's first prepaid meal is delivered, Then referral QUALIFIED, two reward rows status ZERO, no ledger transaction.
- GRO-AC-4 Given `referral.referrer_reward_paise=5000`, When qualified, Then one ledger txn Dr `platform:referral_expense` 5000 / Cr `customer:{referrer}:credit` 5000, idempotent on replay.
- GRO-AC-5 Given referee shares device hash with referrer, Then referral REJECTED `SELF_REFERRAL`, no rewards.
- GRO-AC-6 Given a referee whose first delivered meal is a trial meal, Then referral stays PENDING.
- GRO-AC-7 Growth tables contain no raw phone, address or fingerprint values.
