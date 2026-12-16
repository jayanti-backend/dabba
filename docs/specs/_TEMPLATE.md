# Spec template (every module spec MUST use these headings)

```
# <Module> — Specification
Requirements covered: <IDs from docs/requirements.md>
Open questions touched: <Q-IDs from open-questions.md>

## 1. Purpose
## 2. Functional requirements      (numbered <MOD>-FR-n, each tagged with requirement IDs)
## 3. Business rules               (<MOD>-BR-n; any ambiguous rule = read from policy key, cite Q-ID, never hard-code)
## 4. Data model                   (exact Postgres DDL: tables, columns, types, constraints, indexes; money = bigint paise; dates = date; times = timestamptz)
## 5. API                          (method, path, role(s), request zod-ish shape, response shape, errors)
## 6. Service interface            (exported functions other modules may call; signatures in TypeScript)
## 7. Events / notifications / alerts emitted
## 8. Validations
## 9. Error handling               (error codes: UPPER_SNAKE, HTTP status)
## 10. Permissions                 (role + ownership rule per endpoint)
## 11. Edge cases
## 12. Acceptance criteria         (<MOD>-AC-n, Given/When/Then, testable)
```

Conventions (all modules):
- API prefix `/api/v1`. JSON. Errors: `{ "error": { "code": "CODE", "message": "...", "details"?: {} } }`.
- Auth: Bearer JWT; `req.user = { id, role: 'customer'|'cook'|'rider'|'admin', scopes: string[] }`.
- IDs: `uuid` (gen_random_uuid()). Timestamps `created_at timestamptz default now()`.
- Business dates are Asia/Kolkata `date`.
- Every mutating admin action writes `audit_log` in the same transaction.
- Policies: `policy.get<T>(key)`; keys listed in open-questions.md.
- Cross-module calls only via the other module's service interface (section 6).
- Ledger is the only place money moves: `ledger.post({ idempotencyKey, kind, memo, entries: [{ account, amountPaise }] })`, entries sum to 0. Positive = debit, negative = credit.

# Test-case template (docs/tests/<module>.md)

```
# <Module> — Test Cases
| ID | Type | Requirement/AC | Scenario | Preconditions | Steps | Expected |
```
Type ∈ unit | integration | e2e | security | performance | negative | edge.
IDs `<MOD>-T-nn`. Cover positive, negative, edge, security (authz, IDOR, input), concurrency where relevant. Mark the ~30% most critical as **P0** (these become mandatory automated tests).
