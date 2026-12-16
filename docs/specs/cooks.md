# Cooks — Specification
Requirements covered: COK-01, COK-06, FUL-01, ADM-02, ADM-05 (unavailability declaration), NFR-03, NFR-05, NFR-08
Open questions touched: Q2 (cutoff → short-notice flag), Q12 (working days), Q17 (verification checklist), Q21 (city)

## 1. Purpose
Cook onboarding (profile, kitchen, documents), service area (pincode list + radius around kitchen), ops verification lifecycle, and unavailability periods. Source of truth for "is this cook active and does she serve this location / date". Does **not** own capacity (capacity module) or menus/plans (menus module).

## 2. Functional requirements
| ID | Requirement | Req IDs |
|----|-------------|---------|
| CKS-FR-1 | A user with role `cook` creates exactly one cook profile (display name, bio, cuisine tags, kitchen address + lat/lng, optional FSSAI number). | COK-01 |
| CKS-FR-2 | Cook uploads verification documents by reference: `id_proof`, `fssai_certificate`, `kitchen_photo`. | COK-01, Q17 |
| CKS-FR-3 | Cook sets service area: list of pincodes and/or radius (km) around kitchen lat/lng. | COK-01 |
| CKS-FR-4 | Cook submits for verification; ops verifies, rejects (reason), suspends (reason), reinstates. | COK-01, ADM-02 |
| CKS-FR-5 | Cook or ops declares an unavailability period (start, end, reason, note); cook may cancel a future one. | COK-06, FUL-01 |
| CKS-FR-6 | Unavailability declared after the order cutoff of its first date is flagged short-notice and alerts ops. | COK-06, ADM-06, Q2 |
| CKS-FR-7 | Services answer: serves location? available on date? which verified cooks serve a point (with distance)? | CUS-01, FUL-03 |
| CKS-FR-8 | Customer-facing public profile excludes kitchen street address and cook phone. | NFR-03 |

## 3. Business rules
| ID | Rule |
|----|------|
| CKS-BR-1 | Status machine: `draft → pending_verification → verified`; `pending_verification → rejected → (edit) draft`; `verified ⇄ suspended`. Only `verified` cooks are discoverable/reservable. |
| CKS-BR-2 | Submit requires (Q17 default checklist): display name, kitchen address with lat/lng, ≥1 `id_proof`, ≥1 `kitchen_photo`, service area non-empty. FSSAI optional. Checklist read from policy `cook.verification_required_docs` (Q17, default `["id_proof","kitchen_photo"]`). |
| CKS-BR-3 | A location is served iff `pincode ∈ service_pincodes` **OR** (`service_radius_km` not null AND haversine(kitchen, point) ≤ `service_radius_km`). (Assumption — see new open question NQ-C1.) |
| CKS-BR-4 | `distance_km` is always haversine from kitchen lat/lng (straight line), rounded to 0.1 km. |
| CKS-BR-5 | Unavailability: inclusive `[start_date, end_date]` (Asia/Kolkata), `start_date ≥ today`, length ≤ 60 days, no overlap with another active period of the same cook. Today is allowed (same-day emergency, T9). |
| CKS-BR-6 | `is_short_notice = declared_at > cutoff_instant(start_date)`, cutoff from policy `cutoff.change_hours_before_delivery_day` (Q2). Short notice → ops alert severity `high`. No penalty is applied here (see NQ-C3). |
| CKS-BR-7 | Cancelling an unavailability is allowed only while `start_date > today`; orders already reallocated are **not** moved back (fulfilment decides nothing further). |
| CKS-BR-8 | Suspension takes effect immediately for new reservations; future already-confirmed orders are handled by fulfilment on `cook.suspended`. |
| CKS-BR-9 | Editing kitchen lat/lng or address of a `verified` cook keeps status but raises ops alert `cook.kitchen_changed` (see NQ-C2). |
| CKS-BR-10 | Cook-facing views never contain customer phone/address (enforced by identity projections; this module stores no customer data). |
| CKS-BR-11 | `new_since` for ranking = `verified_at` of first verification (not reset by reinstatement). |

## 4. Data model
```sql
CREATE TABLE cooks (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL UNIQUE REFERENCES users(id),
  display_name      text NOT NULL CHECK (char_length(display_name) BETWEEN 2 AND 60),
  bio               text CHECK (char_length(bio) <= 500),
  cuisine_tags      text[] NOT NULL DEFAULT '{}' CHECK (cardinality(cuisine_tags) <= 10),
  kitchen_line1     text NOT NULL CHECK (char_length(kitchen_line1) BETWEEN 3 AND 200),
  kitchen_locality  text NOT NULL CHECK (char_length(kitchen_locality) BETWEEN 2 AND 80), -- public
  kitchen_pincode   text NOT NULL CHECK (kitchen_pincode ~ '^[1-9][0-9]{5}$'),
  city              text NOT NULL,
  lat               numeric(9,6) NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng               numeric(9,6) NOT NULL CHECK (lng BETWEEN -180 AND 180),
  fssai_number      text CHECK (fssai_number ~ '^[0-9]{14}$'),
  service_radius_km numeric(4,1) CHECK (service_radius_km > 0 AND service_radius_km <= 15),
  status            text NOT NULL DEFAULT 'draft'
                      CHECK (status IN ('draft','pending_verification','verified','rejected','suspended')),
  status_reason     text,
  submitted_at      timestamptz,
  verified_at       timestamptz,       -- first verification; drives new-cook boost
  verified_by       uuid REFERENCES users(id),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX cooks_status_city_idx ON cooks (status, city);

CREATE TABLE cook_service_pincodes (
  cook_id  uuid NOT NULL REFERENCES cooks(id) ON DELETE CASCADE,
  pincode  text NOT NULL CHECK (pincode ~ '^[1-9][0-9]{5}$'),
  PRIMARY KEY (cook_id, pincode)
);
CREATE INDEX csp_pincode_idx ON cook_service_pincodes (pincode);

CREATE TABLE cook_documents (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cook_id     uuid NOT NULL REFERENCES cooks(id),
  kind        text NOT NULL CHECK (kind IN ('id_proof','fssai_certificate','kitchen_photo')),
  file_ref    text NOT NULL CHECK (char_length(file_ref) <= 500),  -- opaque storage key
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  removed_at  timestamptz
);
CREATE INDEX cook_documents_cook_idx ON cook_documents (cook_id) WHERE removed_at IS NULL;

CREATE TABLE cook_unavailability (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cook_id         uuid NOT NULL REFERENCES cooks(id),
  start_date      date NOT NULL,
  end_date        date NOT NULL,
  reason          text NOT NULL CHECK (reason IN ('illness','gas_or_utility','festival',
                    'family_emergency','travel','kitchen_issue','other')),
  note            text CHECK (char_length(note) <= 300),
  declared_by     uuid NOT NULL REFERENCES users(id),
  declared_role   text NOT NULL CHECK (declared_role IN ('cook','admin')),
  is_short_notice boolean NOT NULL,
  cancelled_at    timestamptz,
  cancelled_by    uuid REFERENCES users(id),
  created_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT cu_range CHECK (end_date >= start_date AND end_date - start_date <= 59),
  CONSTRAINT cu_other_note CHECK (reason <> 'other' OR note IS NOT NULL)
);
-- no overlapping active periods per cook (btree_gist extension)
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE cook_unavailability ADD CONSTRAINT cu_no_overlap
  EXCLUDE USING gist (cook_id WITH =, daterange(start_date, end_date, '[]') WITH &&)
  WHERE (cancelled_at IS NULL);
```
If PGlite lacks `btree_gist`, the overlap check runs as `SELECT … FOR UPDATE` on the `cooks` row then an overlap query in the same tx (serialises per cook).

## 5. API
| Method | Path | Role | Request | Response | Errors |
|--------|------|------|---------|----------|--------|
| POST | /cooks/me | cook | `{displayName, bio?, cuisineTags?, kitchen:{line1, locality, pincode, city, lat, lng}, fssaiNumber?}` | `CookPrivate` | COOK_PROFILE_EXISTS, VALIDATION_FAILED |
| GET | /cooks/me | cook | — | `CookPrivate` (+ documents, pincodes, checklist status) | NOT_FOUND |
| PATCH | /cooks/me | cook | partial of POST body | `CookPrivate` | COOK_SUSPENDED |
| PUT | /cooks/me/service-area | cook | `{pincodes: string[], radiusKm: number\|null}` | `{pincodes, radiusKm}` | SERVICE_AREA_EMPTY, VALIDATION_FAILED |
| POST | /cooks/me/documents | cook | `{kind, fileRef}` | `CookDocument` | VALIDATION_FAILED |
| DELETE | /cooks/me/documents/:id | cook | — | 204 | NOT_FOUND, INVALID_STATE (when pending_verification) |
| POST | /cooks/me/submit | cook | — | `CookPrivate` | CHECKLIST_INCOMPLETE `{missing[]}`, INVALID_STATE |
| GET | /cooks/me/unavailability | cook | `?from&to` | `Unavailability[]` | — |
| POST | /cooks/me/unavailability | cook | `{startDate, endDate, reason, note?}` | `Unavailability` | DATE_IN_PAST, UNAVAILABILITY_OVERLAP, RANGE_TOO_LONG, COOK_NOT_VERIFIED |
| DELETE | /cooks/me/unavailability/:id | cook | — | `Unavailability` (cancelled) | NOT_FOUND, UNAVAILABILITY_STARTED |
| GET | /cooks/:cookId/public | any authenticated / public | — | `CookPublic` | NOT_FOUND (non-verified also 404) |
| GET | /admin/cooks | admin | `?status&city&q&limit&cursor` | `{items: CookPrivate[], nextCursor}` | — |
| GET | /admin/cooks/:id | admin | — | `CookPrivate & {documents, unavailability, statusHistory}` | NOT_FOUND |
| POST | /admin/cooks/:id/verify | admin(ops) | `{note?}` | `CookPrivate` | INVALID_STATE, CHECKLIST_INCOMPLETE |
| POST | /admin/cooks/:id/reject | admin(ops) | `{reason}` | `CookPrivate` | INVALID_STATE |
| POST | /admin/cooks/:id/suspend | admin(ops) | `{reason}` | `CookPrivate` | INVALID_STATE |
| POST | /admin/cooks/:id/reinstate | admin(ops) | `{note?}` | `CookPrivate` | INVALID_STATE |
| POST | /admin/cooks/:id/unavailability | admin(ops) | `{startDate, endDate, reason, note}` | `Unavailability` | as cook variant |
| DELETE | /admin/cooks/:id/unavailability/:uid | admin(ops) | `{reason}` | `Unavailability` | UNAVAILABILITY_STARTED |

`CookPublic` = `{id, displayName, bio, cuisineTags, locality, pincode, city, verifiedSince, photoRefs: kitchen_photo[]}` — no `kitchen_line1`, lat/lng, phone, FSSAI number, or docs other than kitchen photos.

## 6. Service interface
All functions accept optional trailing `tx?: Tx`.
```ts
export type CookStatus = 'draft'|'pending_verification'|'verified'|'rejected'|'suspended';
export interface GeoPoint { lat: number; lng: number; pincode: string }
export interface Cook { id: string; userId: string; displayName: string; status: CookStatus; city: string;
  lat: number; lng: number; locality: string; pincode: string; serviceRadiusKm: number|null;
  servicePincodes: string[]; verifiedAt: string|null; cuisineTags: string[] }
export interface Unavailability { id: string; cookId: string; startDate: string; endDate: string;
  reason: UnavailabilityReason; note: string|null; declaredRole: 'cook'|'admin'; isShortNotice: boolean; cancelledAt: string|null }

getCook(cookId: string, tx?: Tx): Promise<Cook>                                  // NOT_FOUND
getCooks(cookIds: string[], tx?: Tx): Promise<Cook[]>
getCookByUserId(userId: string, tx?: Tx): Promise<Cook|null>
assertCookActive(cookId: string, tx?: Tx): Promise<Cook>                         // COOK_NOT_ACTIVE unless verified
getPublicProfiles(cookIds: string[], tx?: Tx): Promise<CookPublic[]>  // CookPublic {id, displayName, bio, cuisineTags, locality, verifiedAt}
getKitchenPickupInfo(cookIds: string[], tx?: Tx): Promise<Array<{ cookId: string; kitchenName: string; line1: string;
  locality: string; pincode: string; lat: number; lng: number }>>   // delivery/containers only (docs/contracts.md)
servesLocation(cookId: string, point: GeoPoint, tx?: Tx): Promise<{ serves: boolean; distanceKm: number }>
findCooksServing(point: GeoPoint, opts?: { city?: string }, tx?: Tx): Promise<Array<{ cookId: string; distanceKm: number }>> // verified only
isAvailableOn(cookId: string, date: string, tx?: Tx): Promise<boolean>           // verified AND no active unavailability covering date
getUnavailableOn(cookIds: string[], dates: string[], tx?: Tx): Promise<Map<string, string[]>> // cookId -> unavailable dates
listUnavailability(cookId: string, range: { from: string; to: string }, tx?: Tx): Promise<Unavailability[]>
declareUnavailability(input: { cookId: string; startDate: string; endDate: string; reason: UnavailabilityReason; note?: string },
  actor: Actor, tx?: Tx): Promise<Unavailability>
cancelUnavailability(unavailabilityId: string, actor: Actor, tx?: Tx): Promise<Unavailability>
// admin (ops) — audited in same tx; emit cook.verified/rejected/suspended/reinstated (docs/contracts.md)
listCooks(f: { status?: CookStatus[]; city?: string; q?: string; cursor?: string; limit?: number }): Promise<{ items: Cook[]; nextCursor: string|null }>
countByStatus(tx?: Tx): Promise<Record<CookStatus, number>>
verify(cookId: string, actor: Actor, note?: string): Promise<Cook>          // INVALID_STATE, CHECKLIST_INCOMPLETE
reject(cookId: string, actor: Actor, note: string): Promise<Cook>
suspend(cookId: string, actor: Actor, note: string): Promise<Cook>
reinstate(cookId: string, actor: Actor, note?: string): Promise<Cook>
getStatusHistory(cookId: string): Promise<Array<{ from: CookStatus|null; to: CookStatus; actorId: string|null; note: string|null; at: string }>> // from audit_log
```
`Actor = { id: string; role: Role; scopes: Scope[] }` (core).

## 7. Events / notifications / alerts emitted
Events via core `events.emit(name, payload, tx)` (docs/contracts.md §1); in-tx subscribers run in the same transaction, after-commit subscribers after commit (see NQ-C4).

| Event | Payload | Consumers |
|-------|---------|-----------|
| `cook.submitted` | `{cookId}` | notifications → ops inbox |
| `cook.verified` / `cook.rejected` | `{cookId, actorId, reason?}` | notifications → cook |
| `cook.suspended` / `cook.reinstated` | `{cookId, actorId, reason}` | capacity (in-tx: block/unblock future dates), fulfilment (after-commit: affected orders), notifications |
| `cook.unavailability_declared` | `{cookId, unavailabilityId, startDate, endDate, isShortNotice, declaredRole, declaredBy}` | capacity (in-tx: block dates), fulfilment (after-commit: reallocation), notifications |
| `cook.unavailability_cancelled` | `{cookId, unavailabilityId, startDate, endDate}` | capacity (in-tx: unblock), notifications |
| `cook.kitchen_changed` | `{cookId, before, after}` | ops alert (medium) |
Alerts: `cook.short_notice_unavailability` (high) when `isShortNotice`; `cook.pending_verification` (low) on submit.

## 8. Validations
- Pincodes: unique, 1–50 entries, each `^[1-9][0-9]{5}$`; radius 0.1–15 km or null; at least one of the two non-empty for submit.
- Dates `YYYY-MM-DD`; compared against `clock.today('Asia/Kolkata')`.
- `cuisineTags`: ≤ 10, each 2–30 chars, lowercase slug.
- `fileRef` must be a server-issued storage key pattern `^uploads/[a-z0-9/_-]+\.(jpg|jpeg|png|pdf)$`.
- Reject/suspend `reason` 5–300 chars.

## 9. Error handling
| Code | HTTP |
|------|------|
| VALIDATION_FAILED, SERVICE_AREA_EMPTY, RANGE_TOO_LONG, DATE_IN_PAST | 400 |
| FORBIDDEN | 403 |
| NOT_FOUND | 404 |
| COOK_PROFILE_EXISTS, INVALID_STATE, UNAVAILABILITY_OVERLAP, UNAVAILABILITY_STARTED | 409 |
| CHECKLIST_INCOMPLETE (`details.missing`), COOK_NOT_VERIFIED, COOK_SUSPENDED, COOK_NOT_ACTIVE | 422 |
DB exclusion violation (23P01) maps to UNAVAILABILITY_OVERLAP.

## 10. Permissions
| Endpoint | Rule |
|----------|------|
| /cooks/me* | role `cook`; resolve cook by `req.user.id`; never accept cookId from body |
| /cooks/:id/public | public; returns 404 unless `verified` |
| /admin/cooks (GET) | admin any scope |
| /admin/cooks/* mutations | admin `ops`; audit_log (before/after) in same tx |
Ops unavailability declarations record `declared_role='admin'`.

## 11. Edge cases
- Same-day unavailability at 08:00 (after cutoff): accepted, short-notice, capacity blocked, fulfilment reallocates today's orders.
- Unavailability spanning weekend/holiday: stored as given; non-working days simply have no orders (Q12).
- Two concurrent declarations with overlapping ranges: exclusion constraint lets exactly one succeed.
- Cook suspended while an unavailability exists: both stand; unsuspend does not cancel the unavailability.
- Rejected cook edits profile → status returns to `draft`, must resubmit.
- Cook removes all pincodes but keeps radius: valid.
- Location exactly on radius boundary: served (`≤`).

## 12. Acceptance criteria
- CKS-AC-1 Given a draft cook missing `kitchen_photo`, when submitting, then 422 CHECKLIST_INCOMPLETE with `missing:["kitchen_photo"]`.
- CKS-AC-2 Given a pending cook, when ops verifies, then status `verified`, `verified_at` set, audit row written, event `cook.verified` emitted.
- CKS-AC-3 Given service pincodes `[411001]` and radius null, when checking a point in 411002 at 1 km, then `serves=false`; with radius 2 km, `serves=true`.
- CKS-AC-4 Given an active unavailability 10–12 Jan, when declaring 12–14 Jan, then 409 UNAVAILABILITY_OVERLAP.
- CKS-AC-5 Given cutoff 22:00 the previous day (Q2 default 14 h), when a cook declares for tomorrow at 23:00, then `isShortNotice=true` and a high alert is raised.
- CKS-AC-6 Given an unavailability declared, then capacity rows for those dates are blocked in the same transaction (via event) and fulfilment is triggered after commit.
- CKS-AC-7 Given a customer, when fetching `/cooks/:id/public`, then response has no street address, lat/lng, phone or FSSAI number.
- CKS-AC-8 Given cook A's token, when calling `DELETE /cooks/me/unavailability/{B's id}`, then 404.
