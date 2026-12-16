# Ledger — Specification
Requirements covered: FIN-01..FIN-09, CUS-03, CUS-11, COK-09, FUL-07, ADM-01 (pending payouts/refunds), NFR-02, NFR-05
Open questions touched: Q4, Q5, Q6, Q7, Q8, Q9, Q10, Q11, Q13, Q14, Q18 (+ new LQ-1..LQ-6 at end)

## 1. Purpose
Single place where money moves. Append-only double-entry ledger in integer paise; payments via a gateway adapter; charge on delivery only (ADR-05); credits, refunds, weekly cook payouts, reversals, statements, reports and a reconciliation job that proves the books tally (T17).

## 2. Functional requirements
| ID | Requirement | Req |
|----|-------------|-----|
| LED-FR-1 | `post()` writes one transaction + ≥2 entries atomically; entries sum to 0; unique `idempotency_key` (replay returns the original txn, `created:false`). | FIN-01, NFR-02 |
| LED-FR-2 | Ledger rows are immutable (DB triggers reject UPDATE/DELETE/TRUNCATE). Corrections only via `reverse()` (mirror entries, `reverses_txn_id`). | FIN-09 |
| LED-FR-3 | Balances are computed from entries only (view `ledger_account_balances`); no stored balance columns. | FIN-01 |
| LED-FR-4 | Gateway adapter (`createOrder`, `verifyWebhookSignature`, `parseWebhook`, `createRefund`, `listCapturedPayments`) + `MockGateway`. `payments` table with status. | Q18, CUS-03 |
| LED-FR-5 | `recordPayment`: on verified `payment.captured` webhook, Dr `gateway:clearing` / Cr `customer:{payer}:prepaid`. Idempotent per gateway payment id. | FIN-02 |
| LED-FR-6 | `chargeDeliveredMeal(chargeContext, tx)`: called only by orders inside the DELIVERED transition; exactly one charge per order (BR-4..BR-7). | FIN-03, FIN-04, FUL-07 |
| LED-FR-7 | `postCustomerCredit`: compensation / referral / manual credit to `customer:{id}:credit`, cost charged to a named account. `moveCost` re-attributes an already posted cost. | FIN-05, FIN-06 |
| LED-FR-8 | Refunds: request → finance approval → gateway refund → posted; rejection/failure handled. | Q4, CUS-11 |
| LED-FR-9 | Weekly payout run: one payout + statement lines per cook; posts Dr `cook:{id}:payable` / Cr `bank:payouts`. Idempotent per period. | FIN-07, COK-09 |
| LED-FR-10 | Customer statement (prepaid + credit, opening/closing) and cook earnings statement. | CUS-11, COK-09 |
| LED-FR-11 | Daily and monthly reports; reconciliation job with invariants R1–R8 → `recon_discrepancies` + alert `financial_discrepancy`. | FIN-08 |

## 3. Business rules
| ID | Rule | Source / policy |
|----|------|-----------------|
| LED-BR-1 | Amounts are integer paise (`bigint`, JS `number` checked with `Number.isSafeInteger`). No floats anywhere. Percent maths: `Math.floor(price * pct / 100)`; remainder stays with cook. | NFR-02 |
| LED-BR-2 | Sign: positive = debit, negative = credit. Liability/revenue accounts are credit-normal; APIs expose "normal" balances (`-sum` for liabilities/revenue). | template |
| LED-BR-3 | Accounts (ADR-04 only): `customer:{uuid}:prepaid`, `customer:{uuid}:credit`, `cook:{uuid}:payable`, `platform:{commission,trial_expense,compensation_expense,replacement_subsidy,referral_expense,rider_fault_expense}`, `gateway:clearing`, `bank:payouts`. Enforced by CHECK regex. | ADR-04 |
| LED-BR-4 | Charge only from inside `orders.transition(→DELIVERED)` (same tx; orders passes the charge context — ledger never calls orders, docs/contracts.md). Any other caller/state is a bug caught by recon R3. SKIPPED/UNFULFILLED/DELIVERY_FAILED/CANCELLED never charged. | ADR-05, T5 |
| LED-BR-5 | Commission = `floor(cookPrice * commission.percent / 100) + commission.flat_paise` (Q5), read with `policy.get(key, order.serviceDate)`. Cook share = cookPrice − commission (must be ≥ 0 else `POLICY_INVALID`). | Q5 |
| LED-BR-6 | Normal charge (`customerPrice == cookPrice`): Dr payer `prepaid` customerPrice; Cr `cook:payable` cookShare; Cr `platform:commission` commission. Payer = subscription owner (Q13). | ADR-05, Q13 |
| LED-BR-7 | Replacement (`cookPrice ≠ customerPrice`): customer billed original price, replacement cook on own price; Dr `platform:replacement_subsidy` (cookPrice − customerPrice, may be negative = credit). Commission base = cookPrice (LQ-1). | Q10 |
| LED-BR-8 | Trial meal (`order.isTrial`): Dr `platform:trial_expense` cookPrice instead of prepaid; Cr `cook:payable` cookPrice (Q7 "cook paid full price" → no commission, LQ-2). | Q7 |
| LED-BR-9 | Funding source for charge: `prepaid` first; shortfall from `customer:credit` (LQ-3). If prepaid + credit < customerPrice → post nothing, error `INSUFFICIENT_BALANCE`, alert `financial_discrepancy`. Balances never go negative. | Q4 |
| LED-BR-10 | Credits are not cash: compensation and referral land in `customer:{payer}:credit`, never refundable in cash. Referral amounts from `referral.*_reward_paise` (Q6; 0 → no txn). | Q6, Q8 |
| LED-BR-11 | Cost party for credits: `{cook}` → Dr `cook:{id}:payable`; `{platform: compensation_expense|rider_fault_expense|referral_expense|trial_expense}`. Party choice is the caller's (support, Q9/Q14). | Q9, Q14 |
| LED-BR-12 | Refunds only from `prepaid`, require finance scope approval; at approval prepaid balance must cover amount; split across captured payments newest-first within each payment's refundable remainder. Period-end action per `balance.period_end_action` (Q4) is executed by subscriptions, not ledger. | Q4 |
| LED-BR-13 | Payout period = 7 days ending `periodEnd` (inclusive, by txn `business_date`). Run day `payout.run_weekday`, period end `payout.period_end_weekday` (LQ-4). Payout amount = cook payable normal balance over txns with `business_date ≤ periodEnd`. Amount ≤ 0 → payout row `carried_forward`, no txn (LQ-5). States: `scheduled → paid` (finance enters bank reference; rails unknown, Q18) or `scheduled → failed` (reversal posted, payable restored, next run re-includes it). | T10, FIN-07, Q18 |
| LED-BR-14 | Reversal: allowed once per txn (`UNIQUE reverses_txn_id`); a reversal cannot be reversed; requires reason; must not drive any customer balance negative (`REVERSAL_WOULD_OVERDRAW`). Meal charges are never re-posted after reversal; amount corrections use kind `adjustment`. | FIN-09 |
| LED-BR-15 | `business_date` = Asia/Kolkata date of the economic event (delivery date for charges, capture date for payments). | NFR-09 |
| LED-BR-16 | GST/tax not modelled (Q11). Gateway → bank settlement not modelled (Q18); `gateway:clearing` holds captured cash. | Q11, Q18 |

## 4. Data model
```sql
CREATE TABLE ledger_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key text NOT NULL UNIQUE,
  kind text NOT NULL CHECK (kind IN ('payment','meal_charge','compensation','compensation_reattribution',
        'referral_reward','credit_adjustment','refund','payout','adjustment','reversal')),
  memo text NOT NULL CHECK (length(memo) BETWEEN 1 AND 500),
  business_date date NOT NULL,
  order_id uuid, payment_id uuid, refund_id uuid, payout_id uuid, complaint_id uuid,
  reverses_txn_id uuid UNIQUE REFERENCES ledger_transactions(id),
  created_by uuid,                          -- null = system
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((kind = 'reversal') = (reverses_txn_id IS NOT NULL)));
CREATE UNIQUE INDEX ux_meal_charge_order ON ledger_transactions(order_id) WHERE kind = 'meal_charge';
CREATE INDEX ix_ltx_date ON ledger_transactions(business_date, kind);

CREATE TABLE ledger_entries (
  id bigserial PRIMARY KEY,
  transaction_id uuid NOT NULL REFERENCES ledger_transactions(id),
  account text NOT NULL CHECK (account ~ ('^(customer:[0-9a-f-]{36}:(prepaid|credit)|cook:[0-9a-f-]{36}:payable|'
     'platform:(commission|trial_expense|compensation_expense|replacement_subsidy|referral_expense|rider_fault_expense)|'
     'gateway:clearing|bank:payouts)$')),
  amount_paise bigint NOT NULL CHECK (amount_paise <> 0));
CREATE INDEX ix_le_account ON ledger_entries(account, transaction_id);

CREATE FUNCTION ledger_immutable() RETURNS trigger LANGUAGE plpgsql AS
$$ BEGIN RAISE EXCEPTION 'LEDGER_IMMUTABLE' USING ERRCODE = 'P0001'; END $$;
CREATE TRIGGER t_ltx_immut BEFORE UPDATE OR DELETE ON ledger_transactions FOR EACH ROW EXECUTE FUNCTION ledger_immutable();
CREATE TRIGGER t_le_immut  BEFORE UPDATE OR DELETE ON ledger_entries     FOR EACH ROW EXECUTE FUNCTION ledger_immutable();
CREATE TRIGGER t_ltx_trunc BEFORE TRUNCATE ON ledger_transactions FOR EACH STATEMENT EXECUTE FUNCTION ledger_immutable();
CREATE TRIGGER t_le_trunc  BEFORE TRUNCATE ON ledger_entries     FOR EACH STATEMENT EXECUTE FUNCTION ledger_immutable();

CREATE FUNCTION ledger_check_txn(tid uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE s bigint; n int; BEGIN
  SELECT COALESCE(SUM(amount_paise),0), COUNT(*) INTO s, n FROM ledger_entries WHERE transaction_id = tid;
  IF s <> 0 OR n < 2 THEN RAISE EXCEPTION 'LEDGER_UNBALANCED txn=% sum=% n=%', tid, s, n; END IF; END $$;
CREATE FUNCTION ledger_entries_balanced() RETURNS trigger LANGUAGE plpgsql AS
$$ BEGIN PERFORM ledger_check_txn(NEW.transaction_id); RETURN NULL; END $$;
CREATE FUNCTION ledger_txn_has_entries() RETURNS trigger LANGUAGE plpgsql AS
$$ BEGIN PERFORM ledger_check_txn(NEW.id); RETURN NULL; END $$;
-- checked at COMMIT: entries trigger proves zero-sum; txn trigger catches a header with no entries
CREATE CONSTRAINT TRIGGER ct_le_balanced AFTER INSERT ON ledger_entries
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION ledger_entries_balanced();
CREATE CONSTRAINT TRIGGER ct_ltx_has_entries AFTER INSERT ON ledger_transactions
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION ledger_txn_has_entries();
-- service ALSO checks Σ=0 and ≥2 entries before INSERT (fail fast with clear error)

CREATE VIEW ledger_account_balances AS
  SELECT account, SUM(amount_paise)::bigint AS balance_paise, COUNT(*) AS entry_count
  FROM ledger_entries GROUP BY account;

CREATE TABLE payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL, subscription_id uuid, period_id uuid,   -- period_id: echoed in payment.captured (contracts.md)
  gateway text NOT NULL, gateway_order_id text NOT NULL UNIQUE, gateway_payment_id text UNIQUE,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  refunded_paise bigint NOT NULL DEFAULT 0 CHECK (refunded_paise BETWEEN 0 AND amount_paise),
  status text NOT NULL CHECK (status IN ('created','captured','failed')),
  ledger_txn_id uuid REFERENCES ledger_transactions(id),
  failure_reason text, captured_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((status = 'captured') = (ledger_txn_id IS NOT NULL)));
CREATE TABLE gateway_events (event_id text PRIMARY KEY, gateway text NOT NULL, type text NOT NULL,
  payload jsonb NOT NULL, received_at timestamptz NOT NULL DEFAULT now());   -- webhook dedupe

CREATE TABLE refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid NOT NULL,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  source text NOT NULL CHECK (source IN ('customer_request','cancellation','ops')),
  reason text NOT NULL,
  status text NOT NULL CHECK (status IN ('requested','approved','processed','rejected','failed')),
  requested_by uuid NOT NULL, decided_by uuid, decided_at timestamptz, decision_note text,
  ledger_txn_id uuid REFERENCES ledger_transactions(id), created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE refund_allocations (refund_id uuid REFERENCES refunds(id), payment_id uuid REFERENCES payments(id),
  amount_paise bigint NOT NULL CHECK (amount_paise > 0), gateway_refund_id text UNIQUE,
  status text NOT NULL CHECK (status IN ('pending','processed','failed')), PRIMARY KEY (refund_id, payment_id));

CREATE TABLE payout_runs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), period_start date NOT NULL,
  period_end date NOT NULL UNIQUE, status text NOT NULL CHECK (status IN ('running','completed')),
  created_by uuid, created_at timestamptz NOT NULL DEFAULT now(), CHECK (period_end = period_start + 6));
CREATE TABLE payouts (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), run_id uuid NOT NULL REFERENCES payout_runs(id),
  cook_id uuid NOT NULL, amount_paise bigint NOT NULL,
  status text NOT NULL CHECK (status IN ('scheduled','paid','failed','carried_forward')),
  ledger_txn_id uuid REFERENCES ledger_transactions(id), bank_reference text, paid_at timestamptz,
  failure_reason text, reversal_txn_id uuid REFERENCES ledger_transactions(id),
  UNIQUE (run_id, cook_id), CHECK ((status = 'carried_forward') = (ledger_txn_id IS NULL)),
  CHECK ((status = 'carried_forward') = (amount_paise <= 0)));
CREATE TABLE payout_lines (payout_id uuid NOT NULL REFERENCES payouts(id), transaction_id uuid NOT NULL REFERENCES ledger_transactions(id),
  kind text NOT NULL, order_id uuid, business_date date NOT NULL, amount_paise bigint NOT NULL,  -- normal sign (+ earns)
  PRIMARY KEY (payout_id, transaction_id));

CREATE TABLE recon_runs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), as_of timestamptz NOT NULL,
  range_from date NOT NULL, range_to date NOT NULL, status text NOT NULL CHECK (status IN ('ok','discrepancies','error')),
  summary jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE recon_discrepancies (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), run_id uuid NOT NULL REFERENCES recon_runs(id),
  invariant text NOT NULL, entity_type text NOT NULL, entity_id text NOT NULL, expected text, actual text,
  UNIQUE (run_id, invariant, entity_type, entity_id));
```

## 5. API (prefix `/api/v1`; amounts are integer `*Paise`)
| Method | Path | Role | Request | Response | Errors |
|--------|------|------|---------|----------|--------|
| POST | /payments/orders | customer | `{subscriptionId uuid, amountPaise int>0}` | `{paymentId, gatewayOrderId, amountPaise, gateway}` | VALIDATION_ERROR, FORBIDDEN |
| POST | /payments/webhook/:gateway | public (signature) | raw body + `x-gateway-signature` | `200 {ok:true}` (also for duplicates) | INVALID_SIGNATURE 401, PAYMENT_AMOUNT_MISMATCH 422 |
| GET | /ledger/me/balance | customer | — | `{prepaidPaise, creditPaise}` | |
| GET | /ledger/me/statement | customer | `?from=date&to=date` (≤ 366 d) | `{accounts:[{account, openingPaise, closingPaise, lines:[{txnId, date, kind, memo, orderId?, amountPaise}]}]}` | INVALID_RANGE |
| POST | /refunds | customer | `{amountPaise, reason ≤500}` | `{refundId, status:'requested'}` | INSUFFICIENT_BALANCE 409 |
| GET | /refunds/me | customer | — | `Refund[]` | |
| GET | /cook/earnings | cook | `?from&to` | `{payablePaise, lines:[{date, orderId?, kind, grossPaise, commissionPaise, netPaise}], totals}` | INVALID_RANGE |
| GET | /cook/payouts, /cook/payouts/:id | cook | — | payout + `payout_lines` | NOT_FOUND (incl. other cook's) |
| GET | /admin/refunds | admin:finance | `?status` | `Refund[]` | |
| POST | /admin/refunds/:id/approve · /reject | admin:finance | `{note ≤500}` | `Refund` | REFUND_NOT_PENDING 409, INSUFFICIENT_BALANCE 409 |
| POST | /admin/ledger/credits | admin:finance | `{customerId, amountPaise>0, chargeTo, reason, idempotencyKey}` | `{txnId}` | VALIDATION_ERROR |
| POST | /admin/ledger/transactions/:id/reverse | admin:finance | `{reason ≥10 chars}` | `{txnId}` | ALREADY_REVERSED, CANNOT_REVERSE_REVERSAL, REVERSAL_WOULD_OVERDRAW 409 |
| GET | /admin/ledger/accounts/:account | admin:finance | `?from&to` | balance + entries | INVALID_ACCOUNT |
| POST | /admin/payouts/runs | admin:finance | `{periodEnd: date}` | `PayoutRun & {payouts}` | PERIOD_NOT_ENDED 422 |
| POST | /admin/payouts/:id/mark-paid · /mark-failed | admin:finance | `{bankReference}` / `{reason}` | `Payout` | INVALID_STATE 409 |
| GET | /admin/reports/daily | admin:finance | `?date` | `DailyReport` | |
| GET | /admin/reports/monthly | admin:finance | `?month=YYYY-MM` | `MonthlyReport` (+ csv `?format=csv`) | |
| POST | /admin/reconciliation/runs · GET /admin/reconciliation/runs/:id | admin:finance | `{from, to}` | `ReconRun & {discrepancies}` | |

`DailyReport = { date, paymentsCapturedPaise, mealsCharged, mealGrossPaise, commissionPaise, cookPayableAccruedPaise, trialExpensePaise, replacementSubsidyPaise, compensationPaise, riderFaultPaise, referralPaise, refundsPaise, payoutsPaise, reversalsCount, closing: { customerPrepaidPaise, customerCreditPaise, cookPayablePaise, gatewayClearingPaise } }`. Monthly = same summed + `opening` + latest recon status.

## 6. Service interface
```ts
type Paise = number; type BizDate = string; // 'YYYY-MM-DD' Asia/Kolkata
type TxnKind = 'payment'|'meal_charge'|'compensation'|'compensation_reattribution'|'referral_reward'
  |'credit_adjustment'|'refund'|'payout'|'adjustment'|'reversal';
type CostParty = { type: 'cook'; cookId: string }
  | { type: 'platform'; account: 'platform:compensation_expense'|'platform:rider_fault_expense'|'platform:referral_expense'|'platform:trial_expense' };
interface TxnRefs { orderId?: string; paymentId?: string; refundId?: string; payoutId?: string; complaintId?: string }
interface PostInput { idempotencyKey: string; kind: TxnKind; memo: string; businessDate: BizDate;
  entries: { account: string; amountPaise: Paise }[]; refs?: TxnRefs; createdBy?: string }

export const ledger = {
  post(i: PostInput, tx?: Tx): Promise<{ txnId: string; created: boolean }>,
  reverse(txnId: string, o: { reason: string; actorId: string }, tx?: Tx): Promise<{ txnId: string }>,
  getBalance(account: string, asOf?: Date): Promise<Paise>,                    // raw debit-positive
  customerBalances(customerId: string): Promise<{ prepaidPaise: Paise; creditPaise: Paise }>, // normal sign
  cookPayable(cookId: string, asOfDate?: BizDate): Promise<Paise>,               // normal sign
  createPaymentOrder(i: { customerId: string; subscriptionId: string; periodId: string; amountPaise: Paise; idempotencyKey: string }, tx?: Tx)
    : Promise<{ paymentId: string; gatewayOrderId: string; gateway: string }>,   // service-only, called by subscriptions (owns ownership check)
  handleWebhook(gateway: string, rawBody: string, signature: string): Promise<{ duplicate: boolean }>,
  recordPayment(i: { gatewayPaymentId: string; gatewayOrderId: string; amountPaise: Paise; capturedAt: Date }, tx?: Tx): Promise<{ paymentId: string; txnId: string; created: boolean }>,
  chargeDeliveredMeal(i: { orderId: string; payerUserId: string; cookId: string; deliveryDate: BizDate; billedPricePaise: Paise;
    cookPricePaise: Paise; funding: 'prepaid'|'trial' }, tx: Tx): Promise<{ txnId: string; created: boolean }>,   // was (orderId) + orders.get
  postCustomerCredit(i: { customerId: string; amountPaise: Paise; kind: 'compensation'|'referral_reward'|'credit_adjustment';
    chargeTo: CostParty; idempotencyKey: string; memo: string; refs?: TxnRefs; createdBy?: string }, tx?: Tx): Promise<{ txnId: string; created: boolean }>,
  moveCost(i: { from: CostParty; to: CostParty; amountPaise: Paise; idempotencyKey: string; memo: string; refs?: TxnRefs; createdBy: string }, tx?: Tx): Promise<{ txnId: string; created: boolean }>,
  requestRefund(i: { customerId: string; amountPaise: Paise; source: 'customer_request'|'cancellation'|'ops'; reason: string; requestedBy: string|null; idempotencyKey?: string }, tx?: Tx): Promise<{ refundId: string }>,
  decideRefund(refundId: string, d: { approve: boolean; note: string; actorId: string }): Promise<Refund>,
  runWeeklyPayouts(periodEnd: BizDate, actorId?: string): Promise<PayoutRun>,     // idempotent per periodEnd
  customerStatement(customerId: string, from: BizDate, to: BizDate): Promise<Statement>,
  cookEarningsStatement(cookId: string, from: BizDate, to: BizDate): Promise<EarningsStatement>,
  dailyReport(date: BizDate): Promise<DailyReport>, monthlyReport(month: string): Promise<MonthlyReport>,
  runReconciliation(from: BizDate, to: BizDate, orders: { orderId: string; status: string }[]): Promise<ReconRun>, // R3 input from ops job (orders.listForReconciliation)
  hashPaymentInstrument(token: string): string,                                   // growth trial key
  pendingSummary(): Promise<{ refunds: { count: number; amountPaise: Paise }; payouts: { count: number; amountPaise: Paise } }>, // ops
  listPayments(customerId: string): Promise<Payment[]>,                            // ops customer 360
};
export interface PaymentGateway {
  readonly name: string;
  createOrder(i: { amountPaise: Paise; receipt: string; notes?: Record<string,string> }): Promise<{ gatewayOrderId: string }>;
  verifyWebhookSignature(rawBody: string, signature: string): boolean;            // constant-time compare
  parseWebhook(rawBody: string): { eventId: string; type: 'payment.captured'|'payment.failed'|'refund.processed'|'refund.failed';
    gatewayOrderId: string; gatewayPaymentId?: string; gatewayRefundId?: string; amountPaise: Paise; occurredAt: Date; failureReason?: string };
  createRefund(i: { gatewayPaymentId: string; amountPaise: Paise; idempotencyKey: string }): Promise<{ gatewayRefundId: string; status: 'pending'|'processed'|'failed' }>;
  listCapturedPayments(from: Date, to: Date): Promise<{ gatewayPaymentId: string; amountPaise: Paise }[]>;
}
// MockGateway: HMAC-SHA256(rawBody, MOCK_GATEWAY_SECRET) hex; in-memory store; test helpers
// simulateCapture(gatewayOrderId, amountPaise?) / simulateFailure(...) return {rawBody, signature}.
```
Idempotency keys: `payment:{gatewayPaymentId}`, `charge:{orderId}`, `refund:{refundId}`, `payout:{periodEnd}:{cookId}`, `reversal:{txnId}`; callers supply keys for credits (`comp:{complaintId}`, `referral:{referralId}:{side}`).

### Dependencies (external functions assumed)
| Function | Used for |
|----------|----------|
| **none from orders/subscriptions** (cycle break, docs/contracts.md): charge context passed by orders; R3 order list passed by ops job; payment ownership checked by subscriptions. `POST /payments/orders` route removed; reconciliation/payout admin routes are aliases of `/ops/jobs/:name/run` | charge, R3, payments |
| `policy.get<T>(key, at?: BizDate)` | commission, referral, payout day |
| `notifications.raiseAlert({ type:'financial_discrepancy', severity, entityType, entityId, message, details })` | discrepancies |
| `notifications.notify(userId, { type, title, body, entityType?, entityId? })` | refund/payout status |
| `audit.write({ actor, action, entityType, entityId, before, after }, tx)` | admin actions |
| `clock.now()`, `db.tx(fn)` (core) | time, transactions |
| `events.emit('payment.captured' \| 'payment.failed', {...})` (core in-process bus) | subscriptions activation |

## 7. Events / notifications / alerts emitted
| Event / alert | When | Payload |
|---------------|------|---------|
| event `payment.captured` / `payment.failed` | after commit of webhook handling | `{ paymentId, gatewayPaymentId, customerId, subscriptionId, periodId, amountPaise }` (+`reason` on failed) |
| event `meal.charged` | after charge commit | `{ orderId, txnId }` |
| alert `financial_discrepancy` (severity high) | recon run with ≥1 discrepancy (one alert per run); INSUFFICIENT_BALANCE on charge; webhook amount mismatch | `{ runId?, invariants[], count }` |
| notify customer | refund approved/rejected/processed/failed; credit posted | |
| notify cook | payout scheduled / paid / failed | `{ payoutId, amountPaise }` |
| alert `payout_failed` (medium) | payout marked failed | |

## 8. Validations
- `amountPaise`: safe integer; > 0 for API inputs; entries non-zero; ≤ 10,000,000 paise per API call (₹1L sanity cap, LQ-6).
- Account strings must match BR-3 regex and the referenced customer/cook must exist (`INVALID_ACCOUNT`).
- `idempotencyKey` 1–200 chars `[A-Za-z0-9:_-]`. Same key with different entries → `IDEMPOTENCY_CONFLICT` 409 (compare normalised entries hash).
- Dates ISO `YYYY-MM-DD`; `from ≤ to`; range ≤ 366 days. `periodEnd` must be `< today` and on `payout.period_end_weekday`.
- Webhook: signature verified on raw bytes before JSON parse; amount must equal `payments.amount_paise`.
- `reason`/`memo` trimmed, 1–500 chars (reversal reason ≥ 10).

## 9. Error handling
| Code | HTTP | Meaning |
|------|------|---------|
| VALIDATION_ERROR | 400 | zod failure |
| INVALID_RANGE / INVALID_ACCOUNT | 400 | |
| INVALID_SIGNATURE | 401 | webhook signature bad; nothing stored |
| FORBIDDEN / NOT_FOUND | 403 / 404 | ownership (cross-tenant ids return 404) |
| ORDER_NOT_DELIVERED | 409 | charge on non-DELIVERED order |
| INSUFFICIENT_BALANCE | 409 | prepaid(+credit) < required |
| IDEMPOTENCY_CONFLICT | 409 | key reused with different payload |
| ALREADY_REVERSED / CANNOT_REVERSE_REVERSAL / REVERSAL_WOULD_OVERDRAW | 409 | |
| REFUND_NOT_PENDING / INVALID_STATE | 409 | state machine |
| PERIOD_NOT_ENDED | 422 | payout for open period |
| PAYMENT_AMOUNT_MISMATCH | 422 | webhook amount ≠ order amount; alert raised; not posted |
| LEDGER_UNBALANCED / LEDGER_IMMUTABLE | 500 | DB guard tripped (bug); tx rolled back, logged |
| POLICY_INVALID | 500 | commission > price etc. |

## 10. Permissions
| Endpoint group | Rule |
|----------------|------|
| `/payments/orders` | customer; must be `ownerCustomerId` of subscription (members of shared subs cannot pay, Q13) |
| `/payments/webhook/*` | unauthenticated; signature mandatory; rate-limited; no JWT |
| `/ledger/me/*`, `/refunds*` | customer; only own `customer:{req.user.id}:*` accounts |
| `/cook/earnings`, `/cook/payouts*` | cook; only own `cook_id`; another cook's payout id → 404 |
| `/admin/ledger/*`, `/admin/refunds/*`, `/admin/payouts/*`, `/admin/reports/*`, `/admin/reconciliation/*` | admin with scope `finance` (ops scope → 403); all mutations audited |
| `chargeDeliveredMeal`, `postCustomerCredit`, `moveCost` | service-only (no HTTP); callers: orders/delivery, support, growth |

## 11. Edge cases
- Webhook delivered twice / out of order (`failed` after `captured`): dedupe by `event_id`; captured is terminal; a late `failed` is ignored and logged.
- Webhook for unknown `gateway_order_id` → 200 + alert `financial_discrepancy` (money captured without a payment row).
- `chargeDeliveredMeal` called concurrently twice → one insert wins (unique idempotency key + `ux_meal_charge_order`); loser returns existing `{created:false}`.
- Order DELIVERED then charge reversed by finance (e.g. delivery proof disputed) → R3 reports it until order state is corrected by orders module; reversal itself never auto-recharged.
- Shared subscription: charge and credits always go to payer (owner), never the member (Q13).
- Replacement cheaper than original → subsidy entry negative (platform gain); zero difference → no subsidy entry (no zero-amount entries).
- Kitchen-fault cost makes cook payable negative → carried forward; next payouts net it (LQ-5).
- Refund approval when prepaid was consumed after request → `INSUFFICIENT_BALANCE`, request stays `requested`.
- Gateway refund fails after posting → reversal posted, refund `failed`, `payments.refunded_paise` decremented in same tx.
- Payout run re-triggered for same `periodEnd` → returns existing run; cook created after run → included next week.
- Midnight IST boundary: delivery at 23:59 IST belongs to that date regardless of UTC.

## 12. Acceptance criteria
- LED-AC-1 Given any transaction whose entries do not sum to 0, When committed, Then the DB rejects it and nothing persists.
- LED-AC-2 Given a ledger row, When any UPDATE/DELETE/TRUNCATE runs, Then it fails with LEDGER_IMMUTABLE.
- LED-AC-3 Given a verified captured webhook for ₹3,000, Then `gateway:clearing` +300000 and payer prepaid normal balance +300000; replaying the webhook changes nothing.
- LED-AC-4 Given an order not in DELIVERED (transition rolled back or never reached), Then no `meal_charge` exists for that order and recon R3 reports any violation.
- LED-AC-5 Given a DELIVERED order price 12000, commission 15%, Then entries: prepaid +12000, cook payable −10200, commission −1800; second call returns same txnId.
- LED-AC-6 Given a trial order, Then trial_expense +cookPrice, cook payable −cookPrice, no customer entry.
- LED-AC-7 Given replacement cookPrice 13000 vs customerPrice 12000, Then prepaid +12000, subsidy +1000, payable −11050, commission −1950.
- LED-AC-8 Given a refund request, When finance approves, Then prepaid debited, clearing credited, gateway refund created; non-finance admin gets 403.
- LED-AC-9 Given a completed week, When payout run executes twice, Then exactly one payout per cook with lines summing to the amount, and payable balance as of periodEnd becomes 0 for positive balances.
- LED-AC-10 Given seeded inconsistencies for each of R1–R8, When reconciliation runs, Then each appears as a discrepancy and one `financial_discrepancy` alert is raised; on a clean ledger status = `ok`, no alert.

### Reconciliation invariants (job, daily 02:00 IST + on demand; read-only)
| ID | Invariant |
|----|-----------|
| R1 | Σ all `ledger_entries.amount_paise` = 0 |
| R2 | every transaction: Σ entries = 0 and ≥ 2 entries |
| R3 | every order with status DELIVERED in range has exactly one `meal_charge` not reversed; no order in any other status has a non-reversed `meal_charge` |
| R4 | for every customer: prepaid and credit normal balances ≥ 0 (and payable never < −`payout` carried amount, info only) |
| R5 | Σ `payouts.amount_paise` (status scheduled/paid) = −Σ `bank:payouts` entries = Σ `cook:*:payable` debits of kind `payout` (net of reversals); each payout = Σ its `payout_lines` |
| R6 | gateway `listCapturedPayments` set = `payments` status captured (id + amount) = `gateway:clearing` debits of kind `payment` |
| R7 | every `payments.captured` and `refunds.processed` row has its ledger txn and vice versa |
| R8 | `gateway:clearing` balance = Σ captured − Σ processed refunds |

## New open questions (proposed, not yet in open-questions.md)
| ID | Question | Placeholder |
|----|----------|-------------|
| LQ-1 | Commission base on replacement orders: cook's own price or customer's original price? Negative subsidy (cheaper replacement) = platform gain or customer credit? | base = cookPrice; gain to platform |
| LQ-2 | Trial meal: does platform take commission ("cook paid full price", Q7)? | no commission |
| LQ-3 | Order of consumption prepaid vs credit; can credits fund meals? | prepaid first, then credit |
| LQ-4 | Payout run day / period boundaries (T10 "weekly") | `payout.run_weekday = 'TUE'`, `payout.period_end_weekday = 'SUN'` |
| LQ-5 | Cook owes platform (negative payable after kitchen-fault costs): carry forward, cap, or recover? | carry forward, no cap |
| LQ-6 | Max single payment / credit / refund limits; finance dual-approval threshold? | ₹1L cap, single approver |
