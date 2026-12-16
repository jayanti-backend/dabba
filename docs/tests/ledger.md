# Ledger — Test Cases
Spec: `docs/specs/ledger.md`. Default fixtures: commission.percent=15, flat=0 (Q5); order price 12000 paise; customer C (payer), cook K; MockGateway secret `test`; clock frozen 2026-12-16 10:00 IST. **P0** = mandatory automated.

| ID | Type | Requirement/AC | Scenario | Preconditions | Steps | Expected |
|----|------|----------------|----------|---------------|-------|----------|
| LED-T-01 | unit | LED-FR-1, AC-1 | Balanced post succeeds | empty ledger | `post` 2 entries +500/−500 | `{created:true}`; 1 txn, 2 entries |
| LED-T-02 | negative | AC-1 | Unbalanced post rejected by service | — | `post` +500/−400 | LEDGER_UNBALANCED; 0 rows |
| LED-T-03 **P0** | integration | AC-1 | DB deferred trigger rejects unbalanced txn (service bypassed) | — | raw SQL insert txn + entries +500/−400; COMMIT | commit fails; 0 rows |
| LED-T-04 | negative | AC-1 | Txn header with zero/one entry | — | raw SQL insert txn only / one entry; COMMIT | commit fails LEDGER_UNBALANCED |
| LED-T-05 **P0** | integration | AC-2 | UPDATE/DELETE/TRUNCATE forbidden | 1 txn | `UPDATE ledger_entries SET amount_paise=1`; `DELETE`; `TRUNCATE` on both tables | each raises LEDGER_IMMUTABLE; data unchanged |
| LED-T-06 | negative | BR-3 | Invalid account name / zero amount | — | post to `customer:abc:wallet`; entry amount 0 | CHECK violation / VALIDATION_ERROR |
| LED-T-07 | unit | LED-FR-1 | Idempotent replay | txn key `k1` posted | `post` same key same entries | `{created:false}`, same txnId, entry count unchanged |
| LED-T-08 | negative | §8 | Same key, different payload | key `k1` posted | `post` key `k1` with +600/−600 | IDEMPOTENCY_CONFLICT 409 |
| LED-T-09 | unit | BR-1 | Non-integer / unsafe amounts | — | post 100.5; 2^53 | VALIDATION_ERROR |
| LED-T-10 **P0** | integration | FR-4, AC-3 | Captured webhook records payment | payment order 300000 created | MockGateway `simulateCapture`; POST webhook | 200; payment `captured`; clearing +300000; `customer:C:prepaid` −300000; event `payment.captured` |
| LED-T-11 **P0** | security | FR-4 | Bad webhook signature | payment created | POST webhook with tampered body | 401 INVALID_SIGNATURE; no gateway_events row; no ledger rows |
| LED-T-12 **P0** | integration | AC-3 | Duplicate webhook | T-10 done | replay same webhook ×2 concurrently | 200 both; still exactly 1 payment txn |
| LED-T-13 | negative | §9 | Webhook amount ≠ order amount | order 300000 | capture event 299000 | 422 PAYMENT_AMOUNT_MISMATCH; no txn; alert `financial_discrepancy` |
| LED-T-14 | edge | §11 | `failed` after `captured`; unknown order id | captured payment | send failed event; send capture for unknown gateway_order_id | status stays captured; unknown → 200 + alert, no txn |
| LED-T-15 | security | §10 | Member of shared subscription tries to create payment order | C owner, M member | M POST /payments/orders | 403 FORBIDDEN |
| LED-T-16 **P0** | integration | FR-6, AC-5 | Charge delivered meal | prepaid 300000; order DELIVERED | `chargeDeliveredMeal` | prepaid +12000, `cook:K:payable` −10200, commission −1800; Σ=0 |
| LED-T-17 **P0** | negative | BR-4, AC-4 | Never charge non-delivered | orders in SCHEDULED, CONFIRMED, PREPARING, READY, PICKED_UP, SKIPPED, REALLOCATING, UNFULFILLED, DELIVERY_FAILED, CANCELLED | call charge for each | ORDER_NOT_DELIVERED ×10; zero ledger rows with those order_ids; prepaid unchanged |
| LED-T-18 **P0** | integration | FR-6 | Double charge (sequential + concurrent) | DELIVERED order | call charge twice; then 5 parallel calls on fresh order | 1 `meal_charge` txn per order; later calls `{created:false}` same txnId |
| LED-T-19 | unit | BR-8, AC-6 | Trial meal | order isTrial, cookPrice 12000 | charge | trial_expense +12000, payable −12000, no customer entries, no commission |
| LED-T-20 | unit | BR-7, AC-7 | Replacement more expensive | customerPrice 12000, cookPrice 13000 | charge | prepaid +12000, subsidy +1000, payable(replacement cook) −11050, commission −1950 |
| LED-T-21 | edge | BR-7 | Replacement cheaper / equal | 12000 vs 11000; 12000 vs 12000 | charge | subsidy −1000; equal → no subsidy entry |
| LED-T-22 | unit | BR-5 | Commission rounding + flat + policy version at serviceDate | pct 15 price 12345; flat 500; policy changed after serviceDate | charge | commission 1851 (floor), cook gets remainder; flat added; old version used |
| LED-T-23 | negative | BR-5 | Commission exceeds price | flat 20000 | charge | POLICY_INVALID; nothing posted |
| LED-T-24 **P0** | negative | BR-9 | Insufficient balance | prepaid 5000, credit 0 | charge 12000 | INSUFFICIENT_BALANCE; no txn; alert raised; prepaid stays ≥0 |
| LED-T-25 | unit | BR-9 | Prepaid shortfall funded from credit | prepaid 10000, credit 5000 | charge 12000 | prepaid +10000, credit +2000 debits; balances 0 / 3000 |
| LED-T-26 | unit | BR-6, Q13 | Shared subscription charges payer | order for member seat M | charge | entries hit `customer:C:prepaid`, none for M |
| LED-T-27 | unit | FR-7 | Compensation credit to cook party | payable −10200 | `postCustomerCredit` 3000 chargeTo cook K | `customer:C:credit` −3000, `cook:K:payable` +3000 |
| LED-T-28 | unit | FR-7 | Referral at 0 paise (Q6 default) | referral policy 0 | postCustomerCredit amount 0 via growth | VALIDATION_ERROR / caller skips; no txn |
| LED-T-29 | unit | FR-7 | `moveCost` platform → cook | compensation posted to compensation_expense | moveCost 3000 to cook K | expense −3000, payable +3000; customer credit unchanged; idempotent |
| LED-T-30 **P0** | integration | FR-8, AC-8 | Refund approved | prepaid 50000 from payment P | request 20000; finance approves; mock refund processed | prepaid +20000 (debit), clearing −20000; refund `processed`; P.refunded 20000 |
| LED-T-31 **P0** | security | §10, AC-8 | Refund approval scope | refund requested | admin with only `ops` scope approves; customer calls admin route | 403 both; status `requested` |
| LED-T-32 | negative | BR-12 | Refund > prepaid, or from credit | prepaid 10000, credit 50000 | request 20000 | INSUFFICIENT_BALANCE 409 (credit not refundable) |
| LED-T-33 | edge | §11 | Balance consumed between request and approval | request 20000; then charges drain prepaid to 5000 | approve | INSUFFICIENT_BALANCE; stays `requested` |
| LED-T-34 | integration | §11 | Gateway refund fails | approved, mock returns failed | process webhook `refund.failed` | reversal txn; refund `failed`; prepaid restored; refunded_paise restored |
| LED-T-35 | unit | BR-12 | Refund split across payments newest-first | P1 30000 (old), P2 10000 (new) | refund 25000 | allocations P2 10000, P1 15000 |
| LED-T-36 **P0** | integration | FR-9, AC-9 | Weekly payout run | K payable 30600 within period, 10200 after periodEnd | run payouts(periodEnd) | payout 30600, 3 lines summing 30600; payable −30600 +30600; bank:payouts −30600; post-period 10200 untouched |
| LED-T-37 | integration | AC-9 | Payout run idempotent + concurrent | — | run same periodEnd twice concurrently | 1 payout_run, 1 payout per cook, 1 txn per cook |
| LED-T-38 | edge | BR-13 | Negative payable carried forward | K payable +2000 (owes) | run payouts | payout `carried_forward`, amount −2000, no txn; next week nets |
| LED-T-39 | negative | §8 | Payout for open/wrong-weekday period | today inside period | POST run | PERIOD_NOT_ENDED 422 / VALIDATION_ERROR |
| LED-T-40 | integration | BR-13 | Payout marked failed | scheduled payout | mark-failed | reversal posted; payable restored; alert `payout_failed`; next run includes amount |
| LED-T-41 **P0** | unit | FR-2, BR-14 | Reversal mirrors entries once | meal charge txn T | reverse T; reverse T again; reverse the reversal | mirror entries Σ=0; ALREADY_REVERSED; CANNOT_REVERSE_REVERSAL |
| LED-T-42 | negative | BR-14 | Reversal would overdraw | payment txn reversed after prepaid consumed | reverse | REVERSAL_WOULD_OVERDRAW 409 |
| LED-T-43 | security | §10 | Reversal requires finance + audit | — | ops admin reverses; finance reverses | 403; finance → audit_log row with reason, same tx |
| LED-T-44 | integration | FR-10 | Customer statement opening/closing | payment, 3 charges, 1 credit across dates | statement from..to | opening + Σ lines = closing for prepaid and credit; matches balance view |
| LED-T-45 **P0** | security | §10 | IDOR on statements/payouts | customers C, D; cooks K, L | D requests C's data via any param; L GET K's payout id | only own data / 404 |
| LED-T-46 | unit | FR-10 | Cook earnings breakdown | 2 normal, 1 trial, 1 kitchen-fault comp | earnings statement | gross/commission/net per line; comp line negative; totals = payable change |
| LED-T-47 | integration | FR-11 | Daily report figures | seeded day (payments, charges, trial, subsidy, comp, refund, payout) | GET daily report | every figure equals seeded sums; IST date boundary respected (23:59 IST event in that day) |
| LED-T-48 | integration | FR-11 | Monthly report = Σ daily, opening(n) = closing(n−1) | 2 months data | GET monthly Nov, Dec | consistency holds; CSV matches JSON |
| LED-T-49 | integration | AC-10 | Clean reconciliation | full happy-path day | run recon | status `ok`; 0 discrepancies; no alert |
| LED-T-50 **P0** | integration | AC-10, R3–R8 | Reconciliation detects each invariant break | seed (via trigger-disabled fixture DB): DELIVERED order without charge; SKIPPED order with charge; negative prepaid; payout without txn; gateway capture not recorded; payment captured w/o txn | run recon | one discrepancy per seeded break with correct invariant id; exactly 1 `financial_discrepancy` alert |
| LED-T-51 | performance | NFR-06 | Recon + monthly report at scale | 2,000 customers × 22 meals, 100 cooks | run recon, monthly report | each < 10 s on PGlite; balance queries use `ix_le_account` |
