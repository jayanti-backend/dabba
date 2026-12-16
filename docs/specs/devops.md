# DevOps — Specification
Requirements covered: NFR-02, NFR-03, NFR-04, NFR-05, NFR-06, NFR-09, NFR-10, ADM-06, FIN-01, FIN-09, RID-06 (ADR-02, ADR-09, ADR-14)
Open questions touched: Q1 (scale → replica count, DB size), Q18 (gateway/OTP provider choice). New: DQ1–DQ6 (§11).

## 1. Purpose
How Dabba is configured, built, tested, migrated, shipped, run, observed, backed up and rolled back. Prefix `DEV`. Hosting provider is not decided (DQ1); everything below is provider-neutral (OCI images + managed Postgres 16 + static hosting or nginx).

## 2. Functional requirements
- DEV-FR-1 Four environments: `local`, `test` (CI), `staging`, `production` (§4.1). (NFR-10)
- DEV-FR-2 All config from env vars, parsed once at boot by a zod schema in `apps/api/src/core/config.ts`; process exits non-zero with a list of invalid keys (values never printed). (NFR-03)
- DEV-FR-3 Forward-only SQL migrations per module, ordered runner, `schema_migrations` with checksum, advisory lock, separate release step. (NFR-02, FIN-09)
- DEV-FR-4 Container images: API (multi-stage, non-root, healthcheck); one nginx image per SPA; `docker-compose.yml` for optional full local stack.
- DEV-FR-5 GitHub Actions CI with required checks on PRs; CD to staging on push to `main`; manual approval for production.
- DEV-FR-6 Scheduled jobs run exactly once per business date across N replicas (advisory lock + idempotency key); `JOBS_ENABLED` switch. (ADR-09)
- DEV-FR-7 Structured JSON logs (pino) with request id and PII redaction; `/healthz`, `/readyz`, `/metrics`. (NFR-03, NFR-05)
- DEV-FR-8 Ops alerts for infrastructure failures written to the `alerts` table (ADR-10) + optional webhook. (ADM-06)
- DEV-FR-9 Daily backups + PITR, quarterly restore drill, documented RPO/RTO. (FIN-01, T17)
- DEV-FR-10 Least-privilege DB roles; ledger immutability enforced at grant level in addition to triggers. (NFR-02, FIN-09)
- DEV-FR-11 Release + rollback runbook; demo seed; branch strategy.

## 3. Business rules
- DEV-BR-1 Production never starts with a default, placeholder or dev secret. `NODE_ENV=production` ⇒ `JWT_SECRET` ≥ 32 bytes and not in a denylist (`dev`, `changeme`, `secret`, values from `.env.example`); `OTP_PROVIDER≠console`; `PAYMENT_GATEWAY≠mock` unless `ALLOW_MOCK_PROVIDERS=true` (staging only, rejected when `APP_ENV=production`).
- DEV-BR-2 Fixed OTP `123456` only when `NODE_ENV ∈ {development,test}` (ADR-07); config refuses `OTP_FIXED_CODE` otherwise.
- DEV-BR-3 Migrations are append-only: a shipped file is never edited or deleted. Fixes = new migration. Checksum mismatch aborts.
- DEV-BR-4 Every migration must be backward-compatible with the previous release's code (expand → migrate → contract over two releases), so app rollback never needs a DB rollback.
- DEV-BR-5 Ledger rows are never edited — not by migrations, scripts or DBAs. Corrections = reversal postings through `ledger.post` (FIN-09).
- DEV-BR-6 `process.env.TZ` is forced to `UTC`; business dates are computed via the injectable clock in `BUSINESS_TZ` (`Asia/Kolkata`) (ADR-12, NFR-09). Cron expressions are interpreted in `BUSINESS_TZ`.
- DEV-BR-7 No PII (phone, address, OTP, tokens, payment instrument) in logs, metrics labels, error messages or alert payloads.
- DEV-BR-8 Only `main` deploys. All changes reach `main` via PR with green required checks.

## 4. Environments & config
### 4.1 Environments
| Env | DB | Jobs | Providers | Deploy trigger |
|-----|----|------|-----------|----------------|
| local | PGlite in-process (`DATABASE_URL` unset or `pglite://./.data/dev`) ; optional compose Postgres | on (manual trigger endpoints too) | console OTP, mock gateway | `pnpm -F api dev` |
| test / CI | PGlite in-memory (`pglite://memory`) per test file; plus job `integration-pg` against `postgres:16` service | off by default; tests call jobs directly | console/mock | every PR + push |
| staging | managed Postgres 16 | on, 1 runner wins lock | mock allowed (`ALLOW_MOCK_PROVIDERS=true`) | auto on `main` |
| production | managed Postgres 16, PITR | on, 1 runner wins lock | real only | manual approval |

### 4.2 Environment variables (zod, `apps/api/src/core/config.ts`)
| Var | Type / default | Prod rule |
|-----|----------------|-----------|
| `NODE_ENV` | `development`\|`test`\|`production`, default `development` | must be `production` |
| `APP_ENV` | `local`\|`ci`\|`staging`\|`production` | required |
| `PORT` | int 1–65535, default 3000 | — |
| `HOST` | default `0.0.0.0` | — |
| `DATABASE_URL` | `postgres://…` or `pglite://…`; default `pglite://./.data/dev` (non-prod only) | required, must be `postgres(ql)://`, `sslmode=require` |
| `DATABASE_POOL_MAX` | int, default 10 | — |
| `JWT_SECRET` | string; dev default `dev-only-secret…` | required, ≥32 bytes, not denylisted (DEV-BR-1) |
| `JWT_ACCESS_TTL_SEC` | int, default 900 | — |
| `CORS_ORIGINS` | comma list of exact origins; default localhost Vite ports | required, `https://` only, no `*` |
| `TRUST_PROXY` | bool, default false | true behind LB |
| `OTP_PROVIDER` | `console`\|`<real>` (Q18) | ≠`console` |
| `OTP_API_KEY` | secret | required if provider real |
| `OTP_FIXED_CODE` | string | forbidden outside dev/test |
| `PAYMENT_GATEWAY` | `mock`\|`razorpay` (Q18) | ≠`mock` (DEV-BR-1) |
| `PAYMENT_KEY_ID` / `PAYMENT_KEY_SECRET` / `PAYMENT_WEBHOOK_SECRET` | secrets | required if gateway real |
| `LOG_LEVEL` | `fatal..trace`, default `info` (`silent` in test) | not `trace`/`debug` |
| `JOBS_ENABLED` | bool, default true (false in test) | — |
| `JOBS_LOCK_TIMEOUT_MS` | int, default 0 (try-lock, no wait) | — |
| `BUSINESS_TZ` | IANA tz, default `Asia/Kolkata` | — |
| `TZ` | forced `UTC` at boot (warn if different) | — |
| `RATE_LIMIT_GLOBAL_PER_MIN` / `RATE_LIMIT_OTP_PER_HOUR` | int, default 300 / 5 | — |
| `METRICS_TOKEN` | secret; if set `/metrics` requires bearer | required |
| `ALERT_WEBHOOK_URL` | url, optional | https |
| `SEED_DEMO` | bool, default false | must be false |
| `GIT_SHA` / `APP_VERSION` | baked at image build | required (shown in `/healthz`) |

SPAs: build-time `VITE_API_BASE_URL` only (no secrets in client bundles; CI greps `dist/` for known secret var names). `.env.example` at repo root lists every var with dev-safe values; `.env*` (except example) git-ignored.

## 5. Pipelines & infrastructure
### 5.1 Migrations (`apps/api/src/core/migrate.ts`, CLI `pnpm -F api migrate`)
- Files: `apps/api/src/modules/<m>/sql/NNN_<name>.sql` (+ `src/core/sql/`). Global order = explicit manifest `apps/api/src/migrations.manifest.ts` (module order per dependency table in architecture.md) then NNN — deterministic, reviewable.
- Table: `schema_migrations(id text primary key /* '<module>/NNN_name' */, checksum text not null /* sha256 of file bytes, LF-normalised */, applied_at timestamptz not null default now(), duration_ms int not null, app_version text)`.
- Algorithm: `SELECT pg_advisory_lock(hashtext('dabba:migrate'))` (blocking, session lock) → load applied → for each applied id, recompute checksum; mismatch or applied-but-missing-file ⇒ abort `MIGRATION_CHECKSUM_MISMATCH`/`MIGRATION_MISSING` → each pending file in its own transaction (file + insert into `schema_migrations`) → unlock. Files may opt out of tx with first line `-- migrate:no-transaction` (e.g. `CREATE INDEX CONCURRENTLY`).
- PGlite: same runner; advisory lock is a no-op-safe call (single connection).
- Release step: deploy runs `node dist/migrate.js` as a one-off job/container **before** rolling app replicas. API boot only *verifies* (`/readyz` fails `MIGRATIONS_PENDING` if DB is behind code); it never migrates in prod. In local/test, `pnpm -F api dev` and test setup auto-migrate.
- Runs as role `dabba_migrator` (§5.6).

### 5.2 Containers
- `apps/api/Dockerfile` (build context = repo root): stage `deps` (`node:24-alpine`, corepack pnpm, `pnpm fetch` with lockfile) → `build` (`pnpm -F api... build`, `pnpm deploy --prod --filter api /out`) → `runtime` (`node:24-alpine`, `tini`, `USER node` uid 1000, `NODE_ENV=production`, copy `/out`, `EXPOSE 3000`, `HEALTHCHECK CMD wget -qO- http://127.0.0.1:3000/healthz || exit 1`, `CMD ["node","dist/server.js"]`). Read-only root FS compatible (writes only to `/tmp`). Labels: `org.opencontainers.image.revision=$GIT_SHA`.
- `infra/docker/spa.Dockerfile` (arg `APP=customer|cook|rider|admin`): build with Vite → `nginxinc/nginx-unprivileged:stable-alpine` (port 8080, non-root). `infra/nginx/spa.conf`: `try_files $uri /index.html`; `/assets/*` `Cache-Control: public, max-age=31536000, immutable`; `index.html`, `sw.js`, `manifest.webmanifest` `Cache-Control: no-cache`; headers `Content-Security-Policy: default-src 'self'; connect-src 'self' $API_ORIGIN; img-src 'self' data: blob:; style-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`, `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(self), geolocation=(self), microphone=()`; `server_tokens off`; `/healthz` returns 200. `$API_ORIGIN` injected via nginx `envsubst` template at container start.
- `docker-compose.yml` (optional path): `postgres:16-alpine` (volume, healthcheck `pg_isready`), `migrate` (API image, `command: node dist/migrate.js`, depends_on db healthy), `api` (depends_on migrate completed), 4 SPA services on 8081–8084. Uses `.env.compose` (dev-safe values). Not required for daily dev.

### 5.3 CI — `.github/workflows/ci.yml` (on `pull_request`, `push: main`)
Concurrency group per ref, cancel-in-progress for PRs. Node 24 via `actions/setup-node` + `pnpm/action-setup`, `cache: pnpm`, `pnpm install --frozen-lockfile`.
| Job | Steps | Required |
|-----|-------|----------|
| `typecheck` | `pnpm -r typecheck` (tsc --noEmit) | yes |
| `lint` | `pnpm lint` (eslint + prettier --check) | yes |
| `test` | `pnpm test -- --coverage` (vitest; PGlite) ; upload junit | yes |
| `integration-pg` | `services: postgres:16` ; `DATABASE_URL=postgres://…` ; `pnpm -F api migrate && pnpm -F api test:integration` (capacity concurrency, ledger triggers/grants, advisory locks, migrations twice) | yes |
| `build` | `pnpm -r build` ; secret-name grep on SPA `dist/` | yes |
| `audit` | `pnpm audit --prod --audit-level=high` (allowlist `audit-allowlist.json` with expiry date) | yes |
| `secrets` | `gitleaks/gitleaks-action` full history on PR diff, config `.gitleaks.toml` | yes |
| `docker` | buildx build API + 4 SPAs (no push on PR); smoke: run API image with PGlite env, curl `/healthz`; `docker run --entrypoint id` asserts uid≠0 ; Trivy scan HIGH/CRITICAL fail | yes |

Branch protection on `main`: required checks above, ≥1 approving review, linear history (squash), no force push, no direct push.

### 5.4 CD — `.github/workflows/deploy.yml`
- On `push: main` after CI green: build + push images tagged `sha-<GIT_SHA>` to GHCR → environment `staging`: run migrate job → roll API → deploy SPAs → smoke (`/readyz`, login with console OTP) → tag `staging-<date>`.
- `workflow_dispatch` with input `sha` → environment `production` (GitHub Environment with required reviewers = 1 of DevOps/Founder; secrets scoped to environment) → same steps with prod images (same digest as staging; never rebuilt).
- Secrets live only in GitHub Environments / host secret manager (DQ1). Never in repo, images, or logs.

### 5.5 Jobs single-run (`apps/api/src/jobs/runner.ts`)
- Scheduler starts only if `JOBS_ENABLED=true`. Each tick for job `name` and business date `d`: in a dedicated connection `SELECT pg_try_advisory_lock(hashtext('dabba:job:'||name))`; false ⇒ skip (another replica runs it), log `job.skipped_locked`.
- Holder inserts `job_runs(job, business_date, status 'running', started_at, instance_id)` with `UNIQUE(job, business_date)` (`ON CONFLICT DO NOTHING`; if existing row is `succeeded` ⇒ skip; `failed` ⇒ retry allowed, attempt+1). On finish set `succeeded|failed`, `finished_at`, `error_code`. Unlock in `finally`; session end releases lock if process dies.
- DDL: `job_runs(id uuid pk default gen_random_uuid(), job text not null, business_date date not null, status text not null check (status in ('running','succeeded','failed')), attempt int not null default 1, instance_id text not null, started_at timestamptz not null default now(), finished_at timestamptz, error_code text, unique (job, business_date))`.
- Business effects remain idempotent independently (e.g. orders unique per seat+date, ledger idempotency keys), so even a lock bug cannot double-charge.
- `running` older than `2× job.timeout` ⇒ alert `JOB_STUCK`. Admin trigger endpoints (ADR-09) go through the same runner.

### 5.6 Database roles (`infra/db/roles.sql`, applied once per env by DBA)
- `dabba_owner` (owns schema, NOLOGIN). `dabba_migrator` (LOGIN, member of owner; used only by release step). `dabba_app` (LOGIN, `CONNECTION LIMIT` per pool): `USAGE` on schema, `SELECT, INSERT, UPDATE, DELETE` on tables, `USAGE` on sequences; no `CREATE`, not owner ⇒ cannot DROP/ALTER/TRUNCATE. `REVOKE UPDATE, DELETE, TRUNCATE ON ledger_transactions, ledger_entries, audit_log, schema_migrations FROM dabba_app`. `ALTER DEFAULT PRIVILEGES` so new tables follow the rule; migrations touching ledger/audit re-assert the revokes. `dabba_readonly` for reporting/support.

### 5.7 Observability
- Logs: pino JSON to stdout; fields `time, level, msg, reqId, route, method, statusCode, durationMs, userId, role, job, gitSha`. `reqId` from incoming `x-request-id` (validated uuid/≤64 chars) else generated; echoed in response header. Redaction (`redact.paths` + censor `[REDACTED]`): `req.headers.authorization`, `req.headers.cookie`, `*.phone`, `*.otp`, `*.code`, `*.token`, `*.accessToken`, `*.refreshToken`, `*.address`, `*.addressLine*`, `*.lat`, `*.lng`, `*.paymentInstrument*`, `*.secret`, `*.password`. Request/response bodies not logged. Phone values that must appear are masked by helper `maskPhone` (`+91******1234`).
- `GET /healthz` (liveness): no DB, 200 `{status:'ok', version, gitSha, uptimeSec}`. `GET /readyz`: `SELECT 1` with 1 s timeout + migrations up-to-date; 200 `{status:'ready'}` or 503 `{status:'not_ready', checks:{db:'fail'|'ok', migrations:'pending'|'ok'}}`. Both unauthenticated, outside `/api/v1`, excluded from rate limit and access-log at info level. During shutdown (SIGTERM) `/readyz` returns 503, server drains for 10 s then closes pool.
- `GET /metrics` (Prometheus text, `prom-client`, bearer `METRICS_TOKEN`): `http_requests_total{route,method,status}`, `http_request_duration_seconds`, `db_pool_in_use`, `job_runs_total{job,status}`, `job_duration_seconds`, `rider_sync_actions_total{result}`, `ledger_postings_total{kind}`. Route labels use templates (`/api/v1/orders/:id`), never raw paths.
- Alerts: `notifications.raiseAlert({type, severity, entity, entityId, dedupeKey})` (ADR-10) for `JOB_FAILED`, `JOB_STUCK`, `JOB_MISSED` (no succeeded run by deadline), `LEDGER_RECON_MISMATCH`, `DB_UNREACHABLE` (raised by peer replica / external uptime probe), `BACKUP_FAILED` (from host). Dedupe by `dedupeKey` while open. If `ALERT_WEBHOOK_URL` set, POST `{type,severity,entity,entityId,at}` (no PII). External uptime check on `/readyz` every 1 min (DQ2).

### 5.8 Backups & DR
- Managed Postgres: daily automated snapshot retained 35 days + WAL archiving for PITR (7-day window min). Weekly logical `pg_dump -Fc` to separate account/bucket, encrypted, retained 12 weeks.
- Targets (**assumption**, DQ3): RPO ≤ 5 min (PITR), RTO ≤ 2 h for production.
- Restore drill quarterly + before launch: restore PITR to a scratch instance, run `pnpm -F api migrate --verify`, run reconciliation report (FIN-08) — ledger balances to zero and totals equal pre-incident report; record result in `docs/runbooks/restore-drill-log.md`.
- Restore never edits ledger rows; if a restore loses postings after the RPO point, missing money movements are re-posted via idempotent replay (gateway webhooks, delivery events) — never manual UPDATEs.

### 5.9 Security ops
- HTTPS only: TLS at LB/CDN, HTTP→HTTPS redirect, HSTS; API `TRUST_PROXY=true` and rejects `x-forwarded-proto=http` in prod.
- CORS: `@fastify/cors` with exact `CORS_ORIGINS` list, `credentials:false` (Bearer tokens), no wildcard.
- Rate limits: `@fastify/rate-limit` global per IP+user; stricter on `/auth/otp/*` (per phone + per IP) and `/rider/sync`; 429 `RATE_LIMITED` with `retry-after`.
- Helmet-equivalent headers on API (`@fastify/helmet`, CSP `default-src 'none'`).
- Dependency updates: Renovate (or Dependabot) weekly grouped PRs, security PRs immediately; lockfile committed; `pnpm audit` gate (§5.3).
- Secret rotation: `JWT_SECRET` supports `JWT_SECRET_PREVIOUS` for verify-only during a 15-min rotation window; provider keys rotated on staff change.
- Images rebuilt weekly for base-image CVEs.

### 5.10 Release & rollback runbook (`docs/runbooks/release.md`)
1. Merge PR to `main` → CI → auto-deploy staging → smoke + manual QA of the day's changes.
2. Dispatch prod deploy with the staging SHA; approver checks: migrations reviewed for DEV-BR-4, no open P1 alerts, not inside the 10:00–14:00 IST delivery window (DQ4).
3. Release step migrates; rolling update (maxUnavailable 0); watch `/readyz`, 5xx rate, `job_runs` for 15 min.
4. Rollback = redeploy previous image tag (`sha-<prev>`); DB stays (expand/contract guarantees compatibility). Never down-migrate. Data fixes via new forward migration or reversal postings.
5. If a job misbehaved: set `JOBS_ENABLED=false` (restart), fix, re-trigger via admin endpoint (idempotent per business date).

### 5.11 Seed & branches
- `apps/api/src/seed.ts` (`pnpm -F api seed`): deterministic demo data (admin ops+finance, 5 cooks with menus/capacity, 20 customers incl. shared + Jain/peanut-allergy, 3 riders, a week of orders, ledger via `ledger.post` only). Refuses when `APP_ENV=production`. Idempotent (fixed UUIDs, `ON CONFLICT DO NOTHING`). Staging reseed = drop+recreate staging DB via workflow `reseed-staging.yml` (manual).
- Branches: one task = one branch `task/<T-ID>-<slug>` in its own git worktree (`git worktree add ../dabba-<T-ID> -b task/<T-ID>-<slug>`), commits per CLAUDE.md, PR → squash into `main`. Hotfix: `hotfix/<slug>` from `main`, same checks. No long-lived `develop`.

## 6. Service interface
```ts
// apps/api/src/core/config.ts
export const configSchema: z.ZodType<Config>;
export function loadConfig(env?: NodeJS.ProcessEnv): Config;           // throws ConfigError({ invalidKeys: string[] })
// apps/api/src/core/migrate.ts
export function migrate(db: Db, opts?: { verifyOnly?: boolean }): Promise<{ applied: string[]; pending: string[] }>;
// apps/api/src/jobs/runner.ts
export function runJob(name: JobName, businessDate: string, fn: (ctx: JobCtx) => Promise<void>): Promise<'ran' | 'skipped_locked' | 'skipped_done' | 'failed'>;
// apps/api/src/core/health.ts
export function registerHealthRoutes(app: FastifyInstance, deps: { db: Db; migrationsStatus: () => Promise<'ok' | 'pending'> }): void;
// apps/api/src/core/logger.ts
export const redactPaths: string[]; export function maskPhone(p: string): string;
```

## 7. Events / notifications / alerts emitted
Alerts (via notifications service): `JOB_FAILED` (high), `JOB_STUCK` (high), `JOB_MISSED` (critical for `order_generation`), `LEDGER_RECON_MISMATCH` (critical), `DB_UNREACHABLE` (critical), `BACKUP_FAILED` (high), `MIGRATION_FAILED` (critical, from release step via webhook). Logs: `config.invalid`, `migrate.applied`, `job.start|done|skipped_locked|failed`, `shutdown.begin|done`.

## 8. Validations
Config schema (§4.2) at boot; migration checksum; `x-request-id` format; `CORS_ORIGINS` each a valid origin (scheme+host+port, no path); CI fails on lockfile drift (`--frozen-lockfile`).

## 9. Error handling
| Code | Where | Effect |
|------|-------|--------|
| `CONFIG_INVALID` | boot | log keys (not values), exit 1 |
| `MIGRATION_CHECKSUM_MISMATCH` / `MIGRATION_MISSING` | migrate | exit 1, no file applied |
| `MIGRATION_FAILED` | migrate | that file's tx rolled back, exit 1, alert |
| `MIGRATIONS_PENDING` | `/readyz` | 503 |
| `DB_UNAVAILABLE` | `/readyz`, any request | 503 |
| `RATE_LIMITED` | API | 429 |
| `CORS_ORIGIN_DENIED` | API preflight | 403, no ACAO header |

## 10. Permissions
`/healthz`, `/readyz`: public, no data beyond status/version. `/metrics`: bearer `METRICS_TOKEN` (or network-restricted). Job trigger endpoints: `admin` + `ops` scope, audited. Prod deploy: GitHub Environment reviewers only. DB: per §5.6.

## 11. Edge cases
- Two replicas boot simultaneously and both run migrate ⇒ second waits on advisory lock, then finds nothing pending.
- Replica dies mid-job ⇒ lock released with session; `job_runs` stays `running` ⇒ `JOB_STUCK` alert; next tick may retry after timeout (status → failed, attempt+1).
- Clock/DST: India has no DST; still compute business date from `BUSINESS_TZ`, never `new Date().toDateString()`.
- PGlite has one connection: job runner must not hold a second connection; uses same `Db` (lock functions still valid).
- Service worker update: rider PWA must never be pinned to old `sw.js` (no-cache) — offline queue survives SW update (IndexedDB schema versioned).
- Behind a pooler (PgBouncer transaction mode) session advisory locks break ⇒ jobs + migrate must use a direct (session) connection (`DATABASE_DIRECT_URL`, optional; DQ5).

New open questions: **DQ1** hosting provider & secret manager (Render/Fly/AWS/GCP?) · **DQ2** uptime/paging tool and who is on call (ops team of 3) · **DQ3** RPO/RTO agreement with finance · **DQ4** deploy freeze windows (lunch 10:00–14:00 IST?) · **DQ5** connection pooler in prod? · **DQ6** log retention period + PII/data-residency (DPDP Act) requirements.

## 12. Acceptance criteria
- DEV-AC-1 Given `NODE_ENV=production` and `JWT_SECRET` unset/short/denylisted, When API starts, Then it exits 1 logging `CONFIG_INVALID` with key names only.
- DEV-AC-2 Given migrations applied, When `migrate` runs again, Then nothing is applied and exit 0; When an applied file is edited, Then it aborts with `MIGRATION_CHECKSUM_MISMATCH`.
- DEV-AC-3 Given two processes run `migrate` concurrently on real Postgres, Then each migration is applied exactly once.
- DEV-AC-4 Given 3 runners fire `order_generation` for the same date, Then exactly one `job_runs` row is `succeeded` and orders are generated once.
- DEV-AC-5 Given `JOBS_ENABLED=false`, Then no scheduled job runs (manual trigger still works).
- DEV-AC-6 `/healthz` is 200 with DB down; `/readyz` is 503 with DB down or migrations pending, 200 otherwise.
- DEV-AC-7 Logs for an OTP login contain no phone digits beyond last 4, no OTP, no Authorization header.
- DEV-AC-8 API and SPA images run as non-root; API healthcheck passes; SPA deep link returns `index.html`; `sw.js` served `Cache-Control: no-cache`; CSP header present.
- DEV-AC-9 A PR with a failing test, lint error, high-severity prod vuln or committed secret cannot be merged.
- DEV-AC-10 `dabba_app` cannot `DROP TABLE` nor `UPDATE/DELETE` ledger or audit rows (permission denied) on real Postgres.
- DEV-AC-11 Production deploy requires an approver and deploys the same image digest verified on staging.
- DEV-AC-12 Seed refuses to run when `APP_ENV=production`; running it twice yields the same row counts.
