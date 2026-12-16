# Identity — Test Cases
Spec: `docs/specs/identity.md`. **P0** = mandatory automated test. Clock injected; `NODE_ENV=test` unless stated.

| ID | Type | Requirement/AC | Scenario | Preconditions | Steps | Expected |
|----|------|----------------|----------|---------------|-------|----------|
| IDN-T-01 **P0** | integration | IDN-FR-1, IDN-AC-1 | New customer signup | Phone +919876543210 unknown | request OTP; verify `123456`, `signupRole=customer`, fingerprint | 200; `isNew=true`; user role customer; `user_devices` row with sha256 hash; JWT claims `{sub, role:'customer', scopes:[], sid}` |
| IDN-T-02 | integration | IDN-FR-1 | Existing user login | Customer exists | request + verify without `signupRole` | 200, `isNew=false`, same user id |
| IDN-T-03 | negative | IDN-FR-2 | Unknown phone without signupRole | — | verify correct code, no `signupRole` | 400 SIGNUP_ROLE_REQUIRED; no user created |
| IDN-T-04 **P0** | security | IDN-BR-1, IDN-AC-2 | Role conflict | Phone registered as cook | verify with `signupRole=customer` | 409 ROLE_CONFLICT; no session row |
| IDN-T-05 **P0** | security | IDN-FR-2 | Self-signup as admin | — | verify with `signupRole=admin` | 400 VALIDATION_FAILED |
| IDN-T-06 | negative | IDN-BR-2 | Wrong code | Challenge open | verify `000000` | 401 OTP_INVALID; `attempts=1` |
| IDN-T-07 **P0** | security | IDN-AC-3 | Attempt exhaustion | 5 wrong attempts made | verify correct code | 401 OTP_ATTEMPTS_EXCEEDED |
| IDN-T-08 | negative | IDN-BR-2 | Expired OTP | Challenge created; clock +5m01s | verify correct code | 401 OTP_EXPIRED |
| IDN-T-09 | edge | §11 | New request invalidates old challenge | Challenge C1 open | request again (after 30 s); verify on C1 | 401 OTP_INVALID; C2 works |
| IDN-T-10 **P0** | edge | §11 | Parallel verify same challenge | Challenge open | fire 2 verifies concurrently with correct code | exactly one 200; other 401 OTP_INVALID; one session |
| IDN-T-11 **P0** | security | IDN-AC-9 | Fixed code disabled in prod | `NODE_ENV=production`, generated code ≠ 123456 | verify `123456` | 401 OTP_INVALID |
| IDN-T-12 | security | IDN-BR-3 | OTP resend throttle | OTP requested < 30 s ago | request again | 429 RATE_LIMITED with `Retry-After` |
| IDN-T-13 | security | IDN-BR-3 | Hourly per-phone limit | 5 requests in last hour | 6th request | 429 |
| IDN-T-14 | security | §9 | No account enumeration | Phone A registered, B not, C blocked | request OTP for A, B, C | identical 200 response shape |
| IDN-T-15 | unit | §8 | Phone normalisation | — | `98765 43210`, `919876543210`, `+91-9876543210` | all → `+919876543210`; `5876543210` rejected |
| IDN-T-16 **P0** | security | IDN-AC-4 | Refresh rotation + reuse detection | Session with token R1 | refresh R1 → R2; refresh R1 again | 2nd call 401 REFRESH_REUSED; R2 also revoked (family) |
| IDN-T-17 | integration | IDN-FR-3 | Logout | Active session | logout; refresh with that token | 401 REFRESH_INVALID |
| IDN-T-18 **P0** | security | IDN-AC-5, IDN-BR-5 | Blocked user | Admin blocks user | verify OTP; refresh | 403 USER_BLOCKED both; all sessions `revoked_at` set |
| IDN-T-19 | security | §10 | Expired access token | Token minted 16 min ago | GET /me | 401 UNAUTHENTICATED |
| IDN-T-20 | security | §10 | Tampered JWT role | Customer token with role edited to admin | GET /admin/users | 401 (signature invalid) |
| IDN-T-21 | integration | IDN-FR-4 | Update profile | Customer | PATCH /me `{firstName:'Asha'}` | 200; updated; unknown key `role` → 400 |
| IDN-T-22 | integration | IDN-FR-5 | Create address | Customer | POST address with lat/lng, `proofType` omitted | 201; `proof_type='customer_otp'`; `address_hash` = computeAddressHash |
| IDN-T-23 | edge | IDN-FR-5 | Single default | Address A default | create B with `isDefault=true` | A no longer default; unique index holds |
| IDN-T-24 **P0** | security | IDN-AC-6 | Address IDOR | Customers A, B | A: GET/PATCH/DELETE B's address id | 404 each; B's row unchanged |
| IDN-T-25 | integration | IDN-BR-8 | Soft delete | Address referenced historically | DELETE; `getAddress(id)`; `assertAddressUsable(id, owner)` | 204; getAddress returns with `deletedAt`; assertAddressUsable → NOT_FOUND |
| IDN-T-26 | negative | §8 | Address limit | 10 active addresses | create 11th | 422 ADDRESS_LIMIT |
| IDN-T-27 | negative | §8 | Invalid pincode / lat | — | pincode `011001`; lat 95 | 400 VALIDATION_FAILED |
| IDN-T-28 | integration | IDN-FR-6 | Dietary profile | Customer | PUT `{diet:'jain', allergens:['peanut','peanut']}` | 200; allergens `['peanut']` |
| IDN-T-29 | negative | IDN-BR-10 | Unknown allergen/diet | — | allergens `['shrimp']`; diet `vegan` | 400 |
| IDN-T-30 | security | §8 | PII in notes | — | notes `call me 9876543210` | 400 VALIDATION_FAILED |
| IDN-T-31 **P0** | security | IDN-AC-7, IDN-FR-9 | Cook-safe projection | Customer with phone, last name, address, profile | `getCookSafeCustomerViews([id])` | keys exactly `userId, firstName, diet, allergens, notes`; serialized JSON contains no phone digits / address text |
| IDN-T-32 | unit | IDN-BR-7 | Address hash stability | — | hash with differing whitespace/case in line1, lat 18.52041 vs 18.52039 | equal hashes; different pincode → different |
| IDN-T-33 | integration | IDN-FR-7 | Trial identity keys | User with 2 devices, 2 addresses | `getTrialIdentityKeys`; `findUsersByTrialKeys({deviceFpHashes:[fp1]})` from another account sharing fp1 | returns both hashes lists; finder returns both user ids |
| IDN-T-34 **P0** | security | §10 | Customer on admin routes | Customer token | GET /admin/users | 403 FORBIDDEN |
| IDN-T-35 | security | §10 | Finance-only admin blocks user | Admin scopes `['finance']` | PATCH /admin/users/:id/status | 403 FORBIDDEN |
| IDN-T-36 **P0** | integration | IDN-AC-8 | Block audited | Ops admin | block user with reason | audit_log row (actor, before.status=active, after.status=blocked) committed in same tx; forced error after audit → neither persisted |
| IDN-T-37 | negative | §9 | Block self | Ops admin | PATCH own status blocked | 409 CANNOT_BLOCK_SELF |
| IDN-T-38 | integration | IDN-FR-8 | Create admin | Ops admin | POST /admin/users `{phone, scopes:['finance']}` | 201 role admin; existing phone → 409 PHONE_EXISTS |
| IDN-T-39 | unit | §4 | DB scope constraint | — | insert customer with `scopes={'ops'}` | CHECK violation |
| IDN-T-40 | security | §8 | Strict body / injection | — | verify with `code: "' OR 1=1--"`, extra keys | 400; no SQL error |
