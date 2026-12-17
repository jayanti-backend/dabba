# Identity — Specification
Requirements covered: CUS-09 (profile part), CUS-12 (identity keys only), COK-01 (account part), RID-01 (account part), NFR-03, NFR-05, NFR-09
Open questions touched: Q7 (trial identity keys), Q19 (address proof type), Q21 (one role per account, city)

## 1. Purpose
Phone-OTP authentication, users and roles, sessions (JWT + refresh), customer addresses, per-person dietary profile, device fingerprints. Owns the **PII boundary**: other modules get customer data only through role-safe projections defined here (section 6).

## 2. Functional requirements
| ID | Requirement | Req IDs |
|----|-------------|---------|
| IDN-FR-1 | Request a 6-digit OTP for an Indian mobile number; verify it to obtain access + refresh tokens. | NFR-03 |
| IDN-FR-2 | First successful verify for an unknown phone creates the user with `signupRole` ∈ customer, cook, rider. Admins are never self-created. | COK-01, RID-01, Q21 |
| IDN-FR-3 | Refresh-token rotation with reuse detection; logout revokes the session. | NFR-03 |
| IDN-FR-4 | Read/update own profile (first name, last name, email, city). | CUS-09 |
| IDN-FR-5 | Customer address book: create, list, update, soft-delete, set default; each address carries lat/lng, pincode, delivery instructions, proof type. | CUS-07, RID-04, Q19 |
| IDN-FR-6 | Per-person dietary profile: diet tag, allergen list, free-text notes (shown to cook). | CUS-09 |
| IDN-FR-7 | Record hashed device fingerprint on every verify; expose hashes + address hashes for trial-abuse checks (growth). | CUS-12, Q7 |
| IDN-FR-8 | Admin (ops) can search users, view a user, block/unblock, create admin users. All audited. | ADM-03, NFR-05 |
| IDN-FR-9 | Role-safe projections: cook view = first name + dietary profile only. | NFR-03 |

## 3. Business rules
| ID | Rule |
|----|------|
| IDN-BR-1 | One role per account (Q21 default). A phone already registered with role X cannot sign in as role Y → `ROLE_CONFLICT`. |
| IDN-BR-2 | OTP: 6 digits, TTL 5 min, max 5 verify attempts per challenge, stored as HMAC-SHA256(code, `OTP_SECRET`). Fixed `123456` only when `NODE_ENV ∈ {test, development}` (ADR-07). Security config, not a business policy. |
| IDN-BR-3 | Rate limits (config): OTP request ≤ 1 per 30 s and ≤ 5 per hour per phone, ≤ 20 per hour per IP; verify ≤ 10 per 15 min per IP. |
| IDN-BR-4 | Access JWT TTL 15 min, claims `{sub, role, scopes, sid}`. Refresh token: 256-bit random, stored hashed, TTL 30 days, rotated on every use; presenting a rotated (already-used) token revokes the whole `family_id`. |
| IDN-BR-5 | Blocked users: verify and refresh rejected (`USER_BLOCKED`); blocking revokes all sessions. Existing access tokens die within ≤ 15 min (accepted risk, see §11). |
| IDN-BR-6 | Address `proof_type` default `customer_otp`; `reception_handover` for reception-only offices (Q19 default). |
| IDN-BR-7 | `address_hash = sha256(lower(collapse_ws(line1)) + '|' + pincode + '|' + round(lat,4) + '|' + round(lng,4))`. Used only for trial abuse matching (Q7); growth owns the matching rule. |
| IDN-BR-8 | Addresses are soft-deleted (`deleted_at`) because subscriptions/orders reference them historically. A deleted address cannot be used for new references. |
| IDN-BR-9 | Phone numbers, last names, emails and address lines are never returned to cook role. Rider address access is delivery's responsibility via `getAddress` for assigned orders only. |
| IDN-BR-10 | Dietary tags/allergens use the shared enums (`packages/shared`): diet ∈ veg, non_veg, egg, jain, no_onion_garlic; allergen ∈ peanut, tree_nut, dairy, gluten, soy, sesame, egg, fish, shellfish, mustard. |

## 4. Data model
```sql
CREATE TABLE users (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone       text NOT NULL UNIQUE CHECK (phone ~ '^\+91[6-9][0-9]{9}$'),
  role        text NOT NULL CHECK (role IN ('customer','cook','rider','admin')),
  scopes      text[] NOT NULL DEFAULT '{}' CHECK (scopes <@ ARRAY['ops','finance']::text[]),
  first_name  text CHECK (char_length(first_name) BETWEEN 1 AND 50),
  last_name   text CHECK (char_length(last_name) <= 50),
  email       text CHECK (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  city        text,                                   -- Q21: single city, value unknown
  status      text NOT NULL DEFAULT 'active' CHECK (status IN ('active','blocked')),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_scopes_admin_only CHECK (role = 'admin' OR scopes = '{}')
);

CREATE TABLE otp_challenges (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone       text NOT NULL,
  code_hash   text NOT NULL,
  expires_at  timestamptz NOT NULL,
  attempts    smallint NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  consumed_at timestamptz,
  request_ip  inet,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX otp_phone_created_idx ON otp_challenges (phone, created_at DESC);

CREATE TABLE auth_sessions (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            uuid NOT NULL REFERENCES users(id),
  family_id          uuid NOT NULL,
  refresh_token_hash text NOT NULL UNIQUE,
  device_fp_hash     text,
  expires_at         timestamptz NOT NULL,
  used_at            timestamptz,            -- set when rotated
  revoked_at         timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX auth_sessions_user_idx ON auth_sessions (user_id) WHERE revoked_at IS NULL;

CREATE TABLE user_devices (
  user_id        uuid NOT NULL REFERENCES users(id),
  fp_hash        text NOT NULL,              -- sha256 of client fingerprint
  first_seen_at  timestamptz NOT NULL DEFAULT now(),
  last_seen_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, fp_hash)
);
CREATE INDEX user_devices_fp_idx ON user_devices (fp_hash);

CREATE TABLE addresses (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id               uuid NOT NULL REFERENCES users(id),
  label                 text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 30),
  line1                 text NOT NULL CHECK (char_length(line1) BETWEEN 3 AND 200),
  line2                 text CHECK (char_length(line2) <= 200),
  landmark              text CHECK (char_length(landmark) <= 100),
  pincode               text NOT NULL CHECK (pincode ~ '^[1-9][0-9]{5}$'),
  city                  text NOT NULL,
  lat                   numeric(9,6) NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng                   numeric(9,6) NOT NULL CHECK (lng BETWEEN -180 AND 180),
  delivery_instructions text CHECK (char_length(delivery_instructions) <= 300),
  proof_type            text NOT NULL DEFAULT 'customer_otp'
                          CHECK (proof_type IN ('customer_otp','reception_handover')),
  is_default            boolean NOT NULL DEFAULT false,
  address_hash          text NOT NULL,
  deleted_at            timestamptz,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX addresses_one_default ON addresses (user_id) WHERE is_default AND deleted_at IS NULL;
CREATE INDEX addresses_user_idx ON addresses (user_id) WHERE deleted_at IS NULL;
CREATE INDEX addresses_hash_idx ON addresses (address_hash);

CREATE TABLE dietary_profiles (
  user_id    uuid PRIMARY KEY REFERENCES users(id),
  diet       text NOT NULL CHECK (diet IN ('veg','non_veg','egg','jain','no_onion_garlic')),
  allergens  text[] NOT NULL DEFAULT '{}' CHECK (allergens <@ ARRAY['peanut','tree_nut','dairy','gluten',
               'soy','sesame','egg','fish','shellfish','mustard']::text[]),
  notes      text CHECK (char_length(notes) <= 200),
  updated_at timestamptz NOT NULL DEFAULT now()
);
```

## 5. API
| Method | Path | Role | Request | Response | Errors |
|--------|------|------|---------|----------|--------|
| POST | /auth/otp/request | public | `{phone}` (10-digit or +91; normalised) | `{challengeId, expiresAt, resendAfterSec}` | VALIDATION_FAILED, RATE_LIMITED |
| POST | /auth/otp/verify | public | `{challengeId, code, deviceFingerprint, signupRole?}` | `{accessToken, refreshToken, user, isNew}` | OTP_INVALID, OTP_EXPIRED, OTP_ATTEMPTS_EXCEEDED, SIGNUP_ROLE_REQUIRED, ROLE_CONFLICT, USER_BLOCKED, RATE_LIMITED |
| POST | /auth/refresh | public | `{refreshToken}` | `{accessToken, refreshToken}` | REFRESH_INVALID, REFRESH_REUSED, USER_BLOCKED |
| POST | /auth/logout | any | `{refreshToken}` | 204 | — |
| GET | /me | any | — | `User` (own, incl. phone) | — |
| PATCH | /me | any | `{firstName?, lastName?, email?, city?}` | `User` | VALIDATION_FAILED |
| GET | /me/addresses | customer | — | `Address[]` (non-deleted) | — |
| POST | /me/addresses | customer | `{label, line1, line2?, landmark?, pincode, city, lat, lng, deliveryInstructions?, proofType?, isDefault?}` | `Address` | VALIDATION_FAILED, ADDRESS_LIMIT |
| PATCH | /me/addresses/:id | customer (owner) | partial of above | `Address` | NOT_FOUND |
| DELETE | /me/addresses/:id | customer (owner) | — | 204 (soft delete) | NOT_FOUND |
| GET | /me/dietary-profile | customer | — | `DietaryProfile \| null` | — |
| PUT | /me/dietary-profile | customer | `{diet, allergens[], notes?}` | `DietaryProfile` | VALIDATION_FAILED |
| GET | /admin/users | admin | `?phone&role&status&limit&cursor` | `{items: User[], nextCursor}` | — |
| GET | /admin/users/:id | admin | — | `User & {addresses, dietaryProfile}` | NOT_FOUND |
| PATCH | /admin/users/:id/status | admin(ops) | `{status:'active'\|'blocked', reason}` | `User` | NOT_FOUND, CANNOT_BLOCK_SELF |
| POST | /admin/users | admin(ops) | `{phone, firstName, scopes:('ops'\|'finance')[]}` → role admin | `User` | PHONE_EXISTS |

All paths prefixed `/api/v1`. `User` = `{id, phone, role, scopes, firstName, lastName, email, city, status, createdAt}`.

## 6. Service interface
All functions accept optional trailing `tx?: Tx` (run inside caller's transaction).
```ts
export type DietaryTag = 'veg'|'non_veg'|'egg'|'jain'|'no_onion_garlic';
export type Allergen = 'peanut'|'tree_nut'|'dairy'|'gluten'|'soy'|'sesame'|'egg'|'fish'|'shellfish'|'mustard';
export interface User { id: string; phone: string; role: Role; scopes: Scope[]; firstName: string|null;
  lastName: string|null; email: string|null; city: string|null; status: 'active'|'blocked'; createdAt: string }
export interface Address { id: string; userId: string; label: string; line1: string; line2: string|null;
  landmark: string|null; pincode: string; city: string; lat: number; lng: number;
  deliveryInstructions: string|null; proofType: 'customer_otp'|'reception_handover'; addressHash: string; deletedAt: string|null }
export interface DietaryProfile { userId: string; diet: DietaryTag; allergens: Allergen[]; notes: string|null }
export interface CookSafeCustomerView { userId: string; firstName: string; diet: DietaryTag|null; allergens: Allergen[]; notes: string|null }

getUser(userId: string, tx?: Tx): Promise<User>                         // NOT_FOUND
getUsers(userIds: string[], tx?: Tx): Promise<User[]>
assertActiveUser(userId: string, role?: Role, tx?: Tx): Promise<User>    // USER_BLOCKED / FORBIDDEN
getAddress(addressId: string, tx?: Tx): Promise<Address>                 // incl. soft-deleted (history)
assertAddressUsable(addressId: string, ownerUserId: string, tx?: Tx): Promise<Address> // NOT_FOUND if not owner or deleted
getDietaryProfile(userId: string, tx?: Tx): Promise<DietaryProfile|null>
getCookSafeCustomerViews(userIds: string[], tx?: Tx): Promise<CookSafeCustomerView[]> // ONLY projection cooks may see
getTrialIdentityKeys(userId: string, tx?: Tx): Promise<{ phone: string; deviceFpHashes: string[]; addressHashes: string[] }>
findUsersByTrialKeys(keys: { phone?: string; deviceFpHashes?: string[]; addressHashes?: string[] }, tx?: Tx): Promise<string[]>
computeAddressHash(a: { line1: string; pincode: string; lat: number; lng: number }): string   // pure
hashPhone(phone: string): string                     // pure HMAC(pepper); seat invites (subscriptions) — docs/contracts.md
hashDeviceFingerprint(raw: string): string           // pure sha256 = user_devices.fp_hash (growth) — docs/contracts.md
revokeAllSessions(userId: string, tx?: Tx): Promise<number>
searchUsers(f: { role?: Role; q?: string; cursor?: string; limit?: number }): Promise<{ items: User[]; nextCursor: string|null }>  // ops (q = phone/name)
listAdmins(scope: Scope, tx?: Tx): Promise<User[]>                    // notifications.notifyAdmins, ops alert assignment
```

## 7. Events / notifications / alerts emitted
| Event (`events.emit`) | Payload | Consumers |
|-------|---------|-----------|
| `identity.user_created` | `{userId, role}` | growth (referral attribution), notifications (welcome) |
| `identity.user_blocked` / `identity.user_unblocked` | `{userId, role, reason, actorId}` | ops alerts, subscriptions (policy TBD) |
≥ 20 failed OTP verifies for one phone in 1 h → emit `identity.otp_abuse_suspected {phoneHash, failures, windowStart}` (after_commit); ops listens and calls `notifications.notifyAdmins('ops', …)`. Identity never calls notifications (notifications → identity.listAdmins; cycle break, docs/contracts.md).

## 8. Validations
- Phone: strip spaces/dashes; accept `[6-9]\d{9}`, `91…`, `+91…`; store E.164.
- `deviceFingerprint`: 8–256 chars; stored only as sha256.
- Address: lat/lng required (map pin; no server geocoder in MVP); max 10 active addresses per user (`ADDRESS_LIMIT`).
- Dietary profile: `allergens` deduplicated; `notes` rejected if they contain a digit run ≥ 10 (phone-number PII guard) or URLs.
- `signupRole` ∈ customer, cook, rider; `admin` → VALIDATION_FAILED.
- All bodies zod-strict (unknown keys rejected).

## 9. Error handling
| Code | HTTP |
|------|------|
| VALIDATION_FAILED | 400 |
| OTP_INVALID | 401 (increments attempts) |
| OTP_EXPIRED / OTP_ATTEMPTS_EXCEEDED | 401 |
| SIGNUP_ROLE_REQUIRED | 400 |
| REFRESH_INVALID / REFRESH_REUSED | 401 |
| UNAUTHENTICATED | 401 |
| USER_BLOCKED | 403 |
| FORBIDDEN | 403 |
| NOT_FOUND | 404 (also used for other users' resources — no existence leak) |
| ROLE_CONFLICT / PHONE_EXISTS / CANNOT_BLOCK_SELF | 409 |
| ADDRESS_LIMIT | 422 |
| RATE_LIMITED | 429 (`Retry-After` header) |
OTP request always returns 200 for valid-format phones (no account enumeration), including blocked users.

## 10. Permissions
| Endpoint group | Rule |
|----------------|------|
| /auth/* | public, rate-limited |
| /me, /me/* | authenticated; `/me/addresses`, `/me/dietary-profile` customer only; rows filtered by `user_id = req.user.id` |
| /admin/users (GET) | admin (any scope) |
| /admin/users (POST), /status | admin with `ops` scope; audit_log with before/after in same tx |
| Service projections | cook-facing data must go through `getCookSafeCustomerViews` |

## 11. Edge cases
- Verify after challenge consumed → OTP_INVALID; two parallel verifies with correct code → exactly one session (consume via `UPDATE … WHERE consumed_at IS NULL RETURNING`).
- New OTP request invalidates prior unconsumed challenges for the phone.
- Blocked user holding a valid access token: up to 15 min access (accepted); auth plugin MAY check `status` per request with 60 s cache.
- Refresh-token theft: attacker and victim both rotate → reuse detected → family revoked; both must re-login.
- Deleting default address: no default remains; subscriptions keep referencing the soft-deleted row for history.
- Same device used by many accounts (family phone): recorded; trial decision belongs to growth (Q7).
- Member of a shared subscription has own account and own dietary profile (Q13).

## 12. Acceptance criteria
- IDN-AC-1 Given an unknown phone, when OTP verified with `signupRole=customer`, then a customer user is created, `isNew=true`, and a device row exists.
- IDN-AC-2 Given a cook account, when verifying with `signupRole=customer`, then 409 ROLE_CONFLICT and no session created.
- IDN-AC-3 Given 5 wrong codes, when the correct code is sent, then 401 OTP_ATTEMPTS_EXCEEDED.
- IDN-AC-4 Given a refresh token already rotated, when it is reused, then 401 REFRESH_REUSED and all sessions in its family are revoked.
- IDN-AC-5 Given a blocked user, when refresh is called, then 403 USER_BLOCKED.
- IDN-AC-6 Given customer A, when A requests customer B's address id, then 404.
- IDN-AC-7 Given `getCookSafeCustomerViews`, then the output objects contain only `userId, firstName, diet, allergens, notes` (no phone, last name, address).
- IDN-AC-8 Given an admin blocks a user, then an audit_log row with before/after exists in the same transaction and sessions are revoked.
- IDN-AC-9 Given `NODE_ENV=production`, then code `123456` is not accepted unless it is the generated code.
