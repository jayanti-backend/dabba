# Notifications — Test Cases
Spec: `docs/specs/notifications.md`. Clock injected; `FakeAdapter` registered instead of console unless stated; policy `notifications.external_channels = ["fake"]`. **P0** = mandatory automated.

| ID | Type | Requirement/AC | Scenario | Preconditions | Steps | Expected |
|----|------|----------------|----------|---------------|-------|----------|
| NTF-T-01 | **P0** integration | NTF-FR-1 | notify stores inbox row | user U | `notify(U, {type:'ORDERS_CONFIRMED', title, body, entityType:'order', entityId})` | one `notifications` row for U, `read_at` null; one `notification_deliveries` row `pending` for channel `fake` |
| NTF-T-02 | **P0** integration | NTF-AC-3 | Rollback suppresses notify | — | in `db.tx`: `notify(U, …, tx)` then throw | no inbox row, no delivery row, FakeAdapter never called |
| NTF-T-03 | integration | NTF-FR-1, NTF-FR-7 | Dispatch after commit | T-01 committed | run `dispatchDue(now)` | FakeAdapter called once with redacted payload; delivery `sent`, `sent_at` set |
| NTF-T-04 | integration | NTF-AC-7 | Adapter failure does not break business tx | FakeAdapter returns `{ok:false, retryable:true}` | commit tx with notify; `dispatchDue` ×2 at +0, +1 min | business rows committed; attempts=2; `next_attempt_at` = now+2 min |
| NTF-T-05 | edge | NTF-BR-9 | Max attempts | adapter always fails; `notifications.max_attempts=5` | advance clock through backoff, dispatch each time | after 5th attempt status `failed`; no further calls; no alert raised |
| NTF-T-06 | unit | NTF-BR-7 | Console adapter redaction | ConsoleAdapter, captured logger | send body "Call 9876543210 at gate" | logged body contains `**********` not the phone; returns ok |
| NTF-T-07 | negative | §8 | notify validation | — | title '' / 121 chars; body 1001 chars; type 'bad type!' | VALIDATION_ERROR each; no row |
| NTF-T-08 | negative | §9 | notify unknown user | — | `notify(randomUuid, …)` | USER_NOT_FOUND thrown inside caller tx |
| NTF-T-09 | **P0** integration | NTF-FR-3 | raiseAlert creates alert | — | `raiseAlert({type:'failed_delivery', severity:'critical', entityType:'order', entityId:O, message, dedupeKey:'fail:O'})` | `{created:true}`; status open; `audience_scope='ops'`; `alert_events.kind='raised'`; event `alert.raised` after commit |
| NTF-T-10 | **P0** integration | NTF-AC-1 | Dedupe open alert | T-09 | raise again same key, new message | same alertId, `created:false`; occurrence_count 2; message updated; row count 1 |
| NTF-T-11 | integration | NTF-AC-2 | Key reusable after resolve | T-09 resolved | raise same key | new row `created:true`; old row still resolved |
| NTF-T-12 | **P0** integration | NTF-BR-2 | Concurrent dedupe | — | 20 parallel `raiseAlert` same key | exactly 1 row; occurrence_count 20; exactly one result `created:true` |
| NTF-T-13 | integration | NTF-BR-2, BR-4 | Severity only rises; ack reopens on escalation | open warning alert K, acknowledged | raise K `info` then K `critical` | after info: severity warning, status acknowledged; after critical: severity critical, status open, event `escalated` |
| NTF-T-14 | unit | NTF-BR-3 | No dedupeKey → always new | — | raise twice without key | 2 rows |
| NTF-T-15 | **P0** negative | NTF-BR-1 | Unknown AlertType rejected | — | `raiseAlert({type:'delivery_exception', …})` and severity `'high'` | VALIDATION_ERROR; no row |
| NTF-T-16 | integration | NTF-FR-8 | Audience scope | — | raise `financial_discrepancy` | `audience_scope='finance'`; `listAlerts({scopes:['ops']})` excludes it |
| NTF-T-17 | **P0** integration | NTF-AC-5 | Critical alert notifies scoped admins | admins A(ops), B(finance), C(ops+finance), A2(ops, blocked) | raise critical `allergen_breach` | inbox `ALERT_CRITICAL` for A and C only |
| NTF-T-18 | **P0** integration | NTF-AC-6, NTF-FR-4 | Ack and resolve audited | open alert | `ackAlert(id, A, 'looking')` then `resolveAlert(id, A, 'rider called')` | statuses acknowledged → resolved; actor/time fields set; 2 `audit_log` rows (`alert.ack`, `alert.resolve`) with before/after; 2 alert_events |
| NTF-T-19 | negative | NTF-BR-5 | Human resolve without note | open alert | `resolveAlert(id, A)` | NOTE_REQUIRED; status unchanged |
| NTF-T-20 | edge | NTF-BR-5 | Idempotent resolve; ack resolved | resolved alert | resolve again; ack | resolve returns alert unchanged (no extra audit); ack → ALERT_NOT_OPEN |
| NTF-T-21 | integration | §6 | System auto-resolve by key | open `delay_pickup:O` | `resolveByDedupeKey('delay_pickup:O', null)` ; call again | first `{resolved:true}`, note `auto`; second `{resolved:false}` |
| NTF-T-22 | **P0** security | NTF-AC-4, NTF-BR-6 | Inbox IDOR | users A, B with rows | A: `GET /notifications` ; A: `POST /notifications/{B row}/read` | list contains only A's rows; mark → 404; B's `read_at` null |
| NTF-T-23 | integration | NTF-FR-2 | Inbox per role + paging + unread | customer, cook, rider, admin each with 25 rows (5 read) | `GET /notifications?limit=20`, follow cursor; `?unread=true`; `GET /unread-count` | 20 + 5 newest-first, no overlap; unread filter 20 items; count 20 — same for all four roles |
| NTF-T-24 | integration | NTF-FR-2 | Mark read idempotent; read-all | 3 unread | read one twice; `read-all` | first `readAt` preserved; unread-count 0; `{updated:2}` |
| NTF-T-25 | security | §10 | Unauthenticated / bad limit | — | no token `GET /notifications`; `?limit=500` | 401; 400 VALIDATION_ERROR |
| NTF-T-26 | unit | NTF-BR-10 | Retention housekeeping | rows aged 91 and 89 days; alerts aged 400 days | run housekeeping | 91-day inbox row deleted; 89 kept; alerts untouched |
