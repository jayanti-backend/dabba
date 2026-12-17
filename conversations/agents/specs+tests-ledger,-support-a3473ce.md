# Agent: Specs+tests: ledger, support

Source: `agent-a3473ce88abc68bbe.jsonl`

## User · 2026-12-16 09:09:39

You are the Business Analyst + QA Lead (finance focus) for "Dabba", a home-cooked meal subscription platform. Project root: "/Users/coditas/Documents/AI Engineer/session 4 " (NOTE: the folder name ends with a trailing space — quote paths).

Read first (all short): docs/discovery/transcript.txt, docs/requirements.md, open-questions.md, docs/architecture.md (ADR-04, ADR-05 especially), docs/specs/_TEMPLATE.md.

Task (Phase 3+4, docs only, NO code): one spec + one test-case file per module, following _TEMPLATE.md exactly:
- docs/specs/ledger.md + docs/tests/ledger.md — append-only double-entry ledger in integer paise (DB triggers forbid UPDATE/DELETE; deferred constraint or code check that each transaction sums to 0; unique idempotency_key). Account naming from ADR-04. Payment gateway adapter interface (createOrder, verify webhook signature) + mock implementation; payments table with status; recordPayment (gateway:clearing debit / customer prepaid credit). chargeDeliveredMeal(orderId) posting prepaid → cook payable + platform commission (commission policy Q5, trial meals → platform:trial_expense instead of customer prepaid, replacement subsidy Q10). Credits (compensation/referral), refunds (finance approval, Q4), weekly payouts (Q: run day; payout statement per cook, payout lines; marks payable settled via bank:payouts), reversals for corrections (FIN-09). Balances computed from entries (account balance view). Customer statement, cook earnings statement. Daily and monthly reports; reconciliation job with explicit invariants (sum of all entries = 0; per-transaction zero-sum; every DELIVERED order has exactly one charge txn and no other order state has one; prepaid balance never negative; payouts == settled payable; gateway captured payments == recorded payments) producing discrepancies → ops alert 'financial_discrepancy'. Customer must never be charged for a non-delivered meal (P0 tests).
- docs/specs/support.md + docs/tests/support.md — ratings (1-5 per delivered order by seat owner, once, feeds Bayesian rating), complaints (late, wrong_item, missing, allergen_breach, quality, other) with status workflow, evidence; responsibility attribution algorithm from timestamps (cook ready_at vs pickup slot, rider picked_at, delivered_at vs promised window, pickup discrepancy reports) → attributed_party ∈ kitchen|rider|platform|customer|undetermined with explanation; compensation per policy matrix (Q8) posted via ledger as customer credit, cost charged to at-fault party per Q9 (cook payable debit for kitchen fault; rider fault → platform:rider_fault_expense per Q14; undetermined → platform:compensation_expense); ops can override attribution with reason (audited); idempotent (one compensation per complaint). Allergen breach = critical alert.

Rules:
- Do NOT invent business rules listed as open: reference policy key + Q-ID.
- Precise, implementable: exact DDL, endpoints, TypeScript service signatures. Concise, tables over prose. ~200-280 lines for ledger, ~150-220 for support; ~35-50 test cases each.
- Other modules are specified in parallel by others; reference them only via plausible service functions (orders.get(orderId), delivery.getTimeline(orderId), notifications.raiseAlert(...), policy.get(key)). List every external function in a "Dependencies" subsection.
When done, reply with: files written, your exported service signatures, external functions assumed, new open questions (don't edit open-questions.md).

- `Bash` List docs and line counts

> **tool result** open-questions.md
> 
> docs:
> adr
> architecture.md
> discovery
> requirements.md
> research
> reviews
> specs
> tests
> 
> docs/adr:
> 
> docs/discovery:
> Dabba discovery call.docx
> transcript.txt
> 
> docs/research:
> 
> docs/reviews:
> 
> docs/specs:
> _TEMPLATE.md
> 
> docs/tests:
>       38 docs/discovery/transcript.txt
>      152 docs/requirements.md
>       30 open-questions.md
>       86 docs/architecture.md
>       39 docs/specs/_TEMPLATE.md
>      345 total

- `Bash` Read all input docs

> **tool result** <persisted-output>
> Output too large (30KB). Full output saved to: /Users/coditas/.claude/projects/-Users-coditas-Documents-AI-Engineer-session-4-/e03e7b81-7647-4539-ab56-9fe5fd3e8f9f/tool-results/b87bmpspd.txt
> 
> Preview (first 2KB):
> Discovery call, auto-generated transcript
> Aniruddha 00:00:04 haan so can you, can you see my, no okay I'm not sharing anything, I'll just talk. is this recording
> Vandith 00:00:11 It's recording. Go ahead, tell me about the idea.
> Aniruddha 00:00:15 so matlab there are so many home books, like aunties, retired people, who make really good food and they have no way to  … [+1626 chars]

- `Read` /Users/coditas/.claude/projects/-Users-coditas-Documents-AI-Engineer-session-4-/e03e7b81-7647-4539-ab56-9fe5fd3e8f9f/tool-results/b87bmpspd.txt

> **tool result** 1	Discovery call, auto-generated transcript
> 2	Aniruddha 00:00:04 haan so can you, can you see my, no okay I'm not sharing anything, I'll just talk. is this recording
> 3	Vandith 00:00:11 It's recording. Go ahead, tell me about the idea.
> 4	Aniruddha 00:00:15 so matlab there are so many home books, like aunties, retired people, who make really good food and they have no way to sell it properly. and then office people, students, they want ghar ka khana every day without, without thinking. so the bar. that's the name. Dabba. we connect both.
> 5	Vandith 00:00:41 And how does a customer use it?
> 6	Aniru … [+31150 chars]

- `Bash` Check for other specs and CLAUDE.md

> **tool result** docs/specs:
> _TEMPLATE.md
> 
> docs/tests:
> # Dabba
> 
> Home-cooked meal subscription platform: customer, cook, rider, admin apps + one API.
> 
> ## Read first
> - `docs/requirements.md` (IDs), `docs/architecture.md` (ADRs, modules), `open-questions.md`.
> - Module spec: `docs/specs/<module>.md`; test cases: `docs/tests/<module>.md`.
> - Work tracking: `task.md` (update status when you finish a task). Plan: `plan.md`.
> 
> ## Non-negotiables
> - Never overbook a cook: capacity only via `capacity.reserve/release` (atomic SQL + CHECK).
> - Money: integer paise, ledger only, append-only, entries sum to 0, corrections by re … [+663 chars]

- `Write` /Users/coditas/Documents/AI Engineer/session 4 /docs/specs/ledger.md

> **tool result** File created successfully at: /Users/coditas/Documents/AI Engineer/session 4 /docs/specs/ledger.md (file state is current in your context — no need to Read it back)

- `Edit` /Users/coditas/Documents/AI Engineer/session 4 /docs/specs/ledger.md

> **tool result** The file /Users/coditas/Documents/AI Engineer/session 4 /docs/specs/ledger.md has been updated successfully. (file state is current in your context — no need to Read it back)

- `Edit` /Users/coditas/Documents/AI Engineer/session 4 /docs/specs/ledger.md

> **tool result** The file /Users/coditas/Documents/AI Engineer/session 4 /docs/specs/ledger.md has been updated successfully. (file state is current in your context — no need to Read it back)

- `Edit` /Users/coditas/Documents/AI Engineer/session 4 /docs/specs/ledger.md

- `Bash` Count ledger spec lines

> **tool result** The file /Users/coditas/Documents/AI Engineer/session 4 /docs/specs/ledger.md has been updated successfully. (file state is current in your context — no need to Read it back)

> **tool result** 316 /Users/coditas/Documents/AI Engineer/session 4 /docs/specs/ledger.md

- `Write` /Users/coditas/Documents/AI Engineer/session 4 /docs/tests/ledger.md

> **tool result** File created successfully at: /Users/coditas/Documents/AI Engineer/session 4 /docs/tests/ledger.md (file state is current in your context — no need to Read it back)

- `Write` /Users/coditas/Documents/AI Engineer/session 4 /docs/specs/support.md

> **tool result** File created successfully at: /Users/coditas/Documents/AI Engineer/session 4 /docs/specs/support.md (file state is current in your context — no need to Read it back)

- `Edit` /Users/coditas/Documents/AI Engineer/session 4 /docs/specs/support.md

- `Edit` /Users/coditas/Documents/AI Engineer/session 4 /docs/specs/support.md

- `Edit` /Users/coditas/Documents/AI Engineer/session 4 /docs/specs/support.md

> **tool result** The file /Users/coditas/Documents/AI Engineer/session 4 /docs/specs/support.md has been updated successfully. (file state is current in your context — no need to Read it back)

> **tool result** The file /Users/coditas/Documents/AI Engineer/session 4 /docs/specs/support.md has been updated successfully. (file state is current in your context — no need to Read it back)

> **tool result** The file /Users/coditas/Documents/AI Engineer/session 4 /docs/specs/support.md has been updated successfully. (file state is current in your context — no need to Read it back)

- `Write` /Users/coditas/Documents/AI Engineer/session 4 /docs/tests/support.md

> **tool result** File created successfully at: /Users/coditas/Documents/AI Engineer/session 4 /docs/tests/support.md (file state is current in your context — no need to Read it back)

- `Bash` Count lines and P0 markers

> **tool result** 316 specs/ledger.md
>      225 specs/support.md
>       56 tests/ledger.md
>       51 tests/support.md
>      648 total
> tests/ledger.md:25
> tests/support.md:21

- `Bash` Demote P0 markers to about 30 percent

> **tool result** ledger.md:15
> support.md:14
> [This command modified 2 files you've previously read: docs/tests/ledger.md, docs/tests/support.md. Call Read before editing.]

### Assistant · 2026-12-16 12:09:17

I've written the ledger and support specs and their test-case files, all following `_TEMPLATE.md`. They are docs only, and I did not edit `open-questions.md`.

The ledger spec came out at 316 lines, above your 200–280 target. The extra length is mostly the DDL, the endpoint table and the reconciliation invariants table. Test cases are 51 for ledger (15 P0) and 46 for support (14 P0), so about 30% are P0.

One conflict for the architecture owner: `architecture.md` says ledger depends only on core. But `chargeDeliveredMeal(orderId)` has to call `orders.get`, and reconciliation has to call `orders.listForReconciliation`. So in practice ledger also depends on orders.

## Files written
- `/Users/coditas/Documents/AI Engineer/session 4 /docs/specs/ledger.md`
- `/Users/coditas/Documents/AI Engineer/session 4 /docs/tests/ledger.md`
- `/Users/coditas/Documents/AI Engineer/session 4 /docs/specs/support.md` (225 lines)
- `/Users/coditas/Documents/AI Engineer/session 4 /docs/tests/support.md`

## Exported service signatures

**ledger** (`Paise = number` checked as a safe integer; `BizDate` = `'YYYY-MM-DD'` in IST; `tx?: Tx` is optional)
- `post(i: PostInput, tx?) → {txnId, created}`
- `reverse(txnId, {reason, actorId}, tx?) → {txnId}`
- `getBalance(account, asOf?) → Paise` (raw sum, debits positive)
- `customerBalances(customerId) → {prepaidPaise, creditPaise}`
- `cookPayable(cookId, asOfDate?) → Paise`
- `createPaymentOrder({customerId, subscriptionId, amountPaise}) → {paymentId, gatewayOrderId}`
- `handleWebhook(gateway, rawBody, signature) → {duplicate}`
- `recordPayment({gatewayPaymentId, gatewayOrderId, amountPaise, capturedAt}, tx?) → {paymentId, txnId, created}`
- `chargeDeliveredMeal(orderId, tx?) → {txnId, created}`
- `postCustomerCredit({customerId, amountPaise, kind: 'compensation'|'referral_reward'|'credit_adjustment', chargeTo: CostParty, idempotencyKey, memo, refs?, createdBy?}, tx?) → {txnId, created}`
- `moveCost({from: CostParty, to: CostParty, amountPaise, idempotencyKey, memo, refs?, createdBy}, tx?) → {txnId, created}`
- `requestRefund({customerId, amountPaise, source, reason, requestedBy}) → {refundId}`
- `decideRefund(refundId, {approve, note, actorId}) → Refund`
- `runWeeklyPayouts(periodEnd, actorId?) → PayoutRun`
- `customerStatement(customerId, from, to)`, `cookEarningsStatement(cookId, from, to)`
- `dailyReport(date)`, `monthlyReport(month)`, `runReconciliation(from, to)`
- `PaymentGateway` interface: `createOrder`, `verifyWebhookSignature`, `parseWebhook`, `createRefund`, `listCapturedPayments`. `MockGateway` signs with HMAC-SHA256 and has `simulateCapture` / `simulateFailure` helpers for tests.
- `CostParty = {type: 'cook', cookId} | {type: 'platform', account: compensation_expense | rider_fault_expense | referral_expense | trial_expense}`

**support** (`Party` = `kitchen|rider|platform|customer|undetermined`)
- `rate({orderId, userId, stars, comment?})`
- `getCookRatingStats(cookId) → {count, sum, average, bayesian}`
- `getCookRatingStatsBulk(cookIds)`
- `fileComplaint({orderId, userId, type, description, evidence?})`
- `attribute(order, timeline, type, policy) → {party, substantiated, explanation}` (pure function, no I/O)
- `computeCompensation(type, party, substantiated, order, alreadyPaidPaise) → {amountPaise, chargeTo}`
- `overrideAttribution(complaintId, {party, substantiated, reason, actorId})`
- `resolve(complaintId, …)`, `reject(complaintId, …)`
- `countOpenComplaints(filter?)`
- `getReliabilitySignals(cookId, from, to)`

## External functions assumed
- **orders**
  - `orders.get(orderId)` returning `{id, status, serviceDate, subscriptionId, payerCustomerId, seatUserId, cookId, customerPricePaise, cookPricePaise, isTrial, isReplacement, reallocatedAt?, deliveredAt?}`
  - `orders.listForReconciliation(from, to)`
- **subscriptions:** `subscriptions.get(id)` returning `{ownerCustomerId}`
- **delivery:** `delivery.getTimeline(orderId)` returning pickup slot, promised window, `readyAt`, `pickedAt`, `deliveredAt`, failure reason, pickup reports and proof type
- **policy:** `policy.get<T>(key, at?)`
- **notifications:** `notifications.raiseAlert({type, severity, entityType, entityId, message, details})` and `notifications.notify(userId, …)`
- **core**
  - `audit.write(tx, …)`
  - `db.tx`
  - `clock.now()`
  - `events.emit('payment.captured' | 'payment.failed' | 'meal.charged' | 'rating.created')`, an in-process bus that subscriptions listens to

## New open questions
Each placeholder lives in the spec as a policy key or default.

| ID | Question | Placeholder |
|----|----------|-------------|
| LQ-1 | On replacement orders, is commission taken on the replacement cook's price or the customer's original price? If the replacement is cheaper, is the difference platform gain? | Cook's own price; gain to platform |
| LQ-2 | Do trial meals carry commission? Q7 says "cook paid full price". | No commission |
| LQ-3 | Is a meal paid from prepaid first and then credit? Can credit pay for meals at all? | Prepaid first, then credit |
| LQ-4 | Which day does the weekly payout run, and where does the period end? | `payout.run_weekday = 'TUE'`, `payout.period_end_weekday = 'SUN'` |
| LQ-5 | When a cook owes the platform after kitchen-fault costs, is it carried forward, capped or recovered? | Carried forward, no cap |
| LQ-6 | What are the per-transaction limits, and is there a threshold for two finance approvers? | ₹1L cap, one approver |
| SQ-1 | How long after delivery can a meal be rated, and can a rating be edited? | 7 days, cannot be edited |
| SQ-2 | Complaint window, attribution grace period, and what counts as a short-notice reallocation. | 24 h, 10 min, 2 h before pickup slot start |
| SQ-3 | Is there compensation for "missing" when the order was never charged (delivery failed or unfulfilled)? | 0 |
| SQ-4 | What compensation applies to `quality` and `other` complaints? Q8 doesn't cover them. | 0% |
| SQ-5 | Can ops change the compensation amount as goodwill? Can a cook see the complaint text or dispute it? | No; cook read-only |
| SQ-6 | Is there a cap on stacking compensation across complaint types on one order, and when do repeat kitchen faults raise an alert? | Cap at the highest %, 3 faults in 7 days |

The rating prior key names (`ranking.rating_prior_c` / `_m`) and the Q8 key names (`compensation.*_pct`) are my naming of values that already exist in Q20 and Q8. Please add them as explicit keys in `open-questions.md`.
