# Cooks — Test Cases
Spec: `docs/specs/cooks.md`. **P0** = mandatory automated test. Clock injected (Asia/Kolkata); policy `cutoff.change_hours_before_delivery_day = 14` (Q2 default) unless stated.

| ID | Type | Requirement/AC | Scenario | Preconditions | Steps | Expected |
|----|------|----------------|----------|---------------|-------|----------|
| CKS-T-01 **P0** | integration | CKS-FR-1 | Create profile | User role cook, no profile | POST /cooks/me valid body | 201; status `draft`; `user_id` = caller |
| CKS-T-02 | negative | CKS-FR-1 | Duplicate profile | Profile exists | POST /cooks/me | 409 COOK_PROFILE_EXISTS |
| CKS-T-03 **P0** | security | §10 | Customer creates cook profile | Customer token | POST /cooks/me | 403 FORBIDDEN |
| CKS-T-04 | negative | §8 | Invalid kitchen | — | pincode `12345`, lat 200, FSSAI `ABC` | 400 VALIDATION_FAILED with field details |
| CKS-T-05 | integration | CKS-FR-3 | Service area set | Draft cook | PUT service-area `{pincodes:['411001','411001','411004'], radiusKm:3}` | 200; pincodes deduped (2) |
| CKS-T-06 | negative | CKS-FR-3 | Empty service area | — | PUT `{pincodes:[], radiusKm:null}` | 400 SERVICE_AREA_EMPTY |
| CKS-T-07 | negative | §8 | Radius bounds / 51 pincodes | — | radius 16; 51 pincodes | 400 each |
| CKS-T-08 **P0** | integration | CKS-AC-1, CKS-BR-2 | Submit with missing doc | Draft, id_proof only | POST submit | 422 CHECKLIST_INCOMPLETE `missing:['kitchen_photo']` |
| CKS-T-09 | integration | CKS-BR-2 | Checklist from policy | Policy `cook.verification_required_docs` = `["id_proof","kitchen_photo","fssai_certificate"]` | submit without fssai | 422 missing `fssai_certificate` |
| CKS-T-10 | integration | CKS-FR-4 | Submit success | Complete checklist | submit | status `pending_verification`; event `cook.submitted`; low alert |
| CKS-T-11 **P0** | integration | CKS-AC-2 | Ops verifies | Pending cook; ops admin | POST verify | `verified`, `verified_at`, `verified_by`; audit_log row; event `cook.verified` |
| CKS-T-12 | negative | CKS-BR-1 | Verify draft | Draft cook | POST verify | 409 INVALID_STATE |
| CKS-T-13 | integration | CKS-BR-1 | Reject → edit → draft | Pending | reject `{reason}`; cook PATCH bio | rejected with reason; after PATCH status `draft` |
| CKS-T-14 **P0** | security | §10 | Finance admin / cook verifying | Admin scopes `['finance']`; cook token | POST /admin/cooks/:id/verify | 403 both |
| CKS-T-15 | integration | CKS-BR-8, CKS-BR-11 | Suspend & reinstate | Verified cook | suspend; reinstate | events `cook.suspended`/`cook.reinstated`; `verified_at` unchanged after reinstate; audit rows |
| CKS-T-16 **P0** | unit | CKS-AC-3, CKS-BR-3 | Serves by pincode OR radius | Kitchen 18.5204,73.8567; pincodes [411001]; radius null | point in 411002 at 1 km; set radius 2 km; recheck | false then true |
| CKS-T-17 | edge | CKS-BR-3 | Radius boundary | radius 3.0 | point at exactly 3.0 km (haversine) | serves=true; at 3.01 → false |
| CKS-T-18 | integration | CKS-FR-7 | findCooksServing returns only verified | Cooks: verified, pending, suspended all covering point | call | only verified cook, with distanceKm (0.1 precision) |
| CKS-T-19 **P0** | integration | CKS-FR-5 | Declare unavailability | Verified cook; today 2027-01-04 10:00 | POST `{2027-01-06..2027-01-07, illness}` | 201; `is_short_notice=false`; event `cook.unavailability_declared` |
| CKS-T-20 **P0** | integration | CKS-AC-5, CKS-BR-6 | Short notice | Now 2027-01-05 23:00 | declare for 2027-01-06 | `is_short_notice=true`; alert `cook.short_notice_unavailability` severity high |
| CKS-T-21 | edge | CKS-BR-5 | Same-day emergency | Now 08:00 | declare today, reason `gas_or_utility` | 201, short-notice true |
| CKS-T-22 | negative | CKS-BR-5 | Past date | — | start yesterday | 400 DATE_IN_PAST |
| CKS-T-23 | negative | CKS-BR-5 | Too long / end<start | — | 61 days; end before start | 400 RANGE_TOO_LONG / VALIDATION_FAILED |
| CKS-T-24 | negative | §4 | Reason other without note | — | reason `other`, no note | 400 |
| CKS-T-25 **P0** | negative | CKS-AC-4 | Overlap rejected | Active 10–12 Jan | declare 12–14 Jan | 409 UNAVAILABILITY_OVERLAP |
| CKS-T-26 **P0** | integration | CKS-AC-4, §11 | Concurrent overlapping declarations | Postgres 16 (2 connections) | two tx declare 10–12 and 11–13 simultaneously | exactly one committed; other 409 |
| CKS-T-27 | integration | CKS-BR-5 | Overlap with cancelled ok | 10–12 cancelled | declare 10–12 | 201 |
| CKS-T-28 | integration | CKS-BR-7 | Cancel future | Unavailability starting tomorrow | DELETE | cancelled; event `cook.unavailability_cancelled` |
| CKS-T-29 | negative | CKS-BR-7 | Cancel started | Start = today | DELETE | 409 UNAVAILABILITY_STARTED |
| CKS-T-30 **P0** | integration | CKS-AC-6 | Capacity blocked in same tx | Capacity handler registered; force failure after emit | declare | rollback leaves neither unavailability nor blocked rows; normal run: rows blocked and committed together |
| CKS-T-31 | integration | CKS-FR-5 | Ops declares for cook | Ops admin | POST /admin/cooks/:id/unavailability | `declared_role='admin'`; audit_log row |
| CKS-T-32 | unit | CKS-FR-7 | isAvailableOn | Unavailability 10–12; suspended cook | dates 9, 10, 12, 13; suspended cook any date | true,false,false,true; suspended → false |
| CKS-T-33 **P0** | security | CKS-AC-7, CKS-FR-8 | Public profile hides PII | Verified cook | GET /cooks/:id/public | no `kitchen_line1`, lat/lng, phone, fssai, id docs; only kitchen photos |
| CKS-T-34 | security | CKS-FR-8 | Non-verified public profile | Pending cook | GET /cooks/:id/public | 404 |
| CKS-T-35 **P0** | security | CKS-AC-8 | Unavailability IDOR | Cooks A, B | A deletes B's unavailability id | 404; B's row unchanged |
| CKS-T-36 | security | §10 | Body cookId ignored | Cook A | PUT service-area with `cookId: B` in body | 400 (strict schema) — B unchanged |
| CKS-T-37 | integration | CKS-BR-9 | Kitchen move alert | Verified cook | PATCH kitchen lat/lng | status stays verified; alert `cook.kitchen_changed` with before/after |
| CKS-T-38 | negative | §8 | Document fileRef pattern | — | fileRef `http://evil/x.exe` | 400 |
| CKS-T-39 | integration | CKS-FR-7 | getUnavailableOn batch | 3 cooks, mixed ranges | call with 5 dates | map matches ranges exactly; single SQL query |
