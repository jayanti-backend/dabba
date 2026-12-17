# Agent: DevOps spec + tests

Source: `agent-a471e0adfe49e3e5a.jsonl`

## User · 2026-12-16 09:11:32

You are the DevOps Lead for "Dabba", a home-cooked meal subscription platform. Project root: "/Users/coditas/Documents/AI Engineer/session 4 " (NOTE: folder name ends with a trailing space — quote paths).

Read first: docs/requirements.md, docs/architecture.md, open-questions.md, docs/specs/_TEMPLATE.md, CLAUDE.md.

Context: pnpm monorepo (Node 24, TypeScript). apps/api = Fastify modular monolith, Postgres 16 in prod via DATABASE_URL, PGlite in-process for dev/test (no Docker on the dev machine). Four Vite React SPAs: apps/customer, apps/cook, apps/rider (PWA, offline), apps/admin. packages/shared, ui, api-client. Git repo on `main`, no remote yet (GitHub assumed later). In-process scheduler runs jobs (order generation, SLA monitors, payouts) — must run exactly once with multiple API replicas.

Task (docs only, NO code): write docs/specs/devops.md + docs/tests/devops.md, adapting the template sections (Data model → Environments & config; API → Pipelines & infrastructure). Cover, concisely and implementably:
- Environments: local (PGlite), test/CI (PGlite + one job against real Postgres service container), staging, production. Config via env vars validated at startup with zod (list every var: DATABASE_URL, JWT_SECRET, PORT, CORS_ORIGINS, OTP_PROVIDER, PAYMENT_GATEWAY, LOG_LEVEL, JOBS_ENABLED, TZ...); fail fast on missing secrets in prod; never default secrets in prod.
- Migrations: forward-only SQL files per module, ordered runner with schema_migrations table + checksum, advisory lock so concurrent replicas don't race, run as a separate release step.
- Containers: multi-stage Dockerfile for API (non-root, healthcheck), static SPA images (nginx, SPA fallback, security headers/CSP, service-worker no-cache), docker-compose.yml for local full-stack with Postgres (optional path, since dev uses PGlite).
- CI (GitHub Actions): install with pnpm cache, typecheck, lint, unit+integration tests, build all apps, Postgres-service integration job, dependency audit (pnpm audit --prod, fail on high), secret scan (gitleaks), docker build; required checks on PRs; CD to staging on main, manual approval to prod.
- Jobs single-run: Postgres advisory lock per job + idempotency per business date; JOBS_ENABLED flag.
- Observability: structured JSON logs (pino) with request id, PII redaction (phone, address, tokens), /healthz (liveness) and /readyz (db check), basic metrics endpoint or log-based metrics, alerting hooks tied to ops alerts table.
- Backups & DR: daily Postgres backups + PITR, restore drill, RPO/RTO targets (mark as assumption), ledger never edited.
- Security ops: secrets management, HTTPS only, CORS allowlist, rate limits, dependency updates, least-privilege DB role (app role cannot DROP; ledger UPDATE/DELETE also revoked at grant level).
- Release/rollback runbook, seed data for demo env, branch strategy (task branches via git worktrees → PR → main).
Size: ~150-220 lines spec, ~25-35 test cases (e.g. config validation fails fast, migration idempotent/checksum mismatch detection, advisory lock prevents double job run, healthz/readyz behaviour, log redaction, container runs as non-root, SPA fallback, CI fails on failing test).
Reply with: files written, list of concrete deliverable files the implementation should create (paths), and any new open questions (don't edit open-questions.md).

- `Bash` List docs and line counts

> **tool result** Exit code 1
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
> (eval):1: no matches found: docs/tests/*.md

- `Read` /Users/coditas/Documents/AI Engineer/session 4 /docs/specs/_TEMPLATE.md

- `Read` /Users/coditas/Documents/AI Engineer/session 4 /CLAUDE.md

- `Read` /Users/coditas/Documents/AI Engineer/session 4 /docs/architecture.md

- `Read` /Users/coditas/Documents/AI Engineer/session 4 /open-questions.md

- `Read` /Users/coditas/Documents/AI Engineer/session 4 /docs/requirements.md

> **tool result** 1	# Spec template (every module spec MUST use these headings)
> 2	
> 3	```
> 4	# <Module> — Specification
> 5	Requirements covered: <IDs from docs/requirements.md>
> 6	Open questions touched: <Q-IDs from open-questions.md>
> 7	
> 8	## 1. Purpose
> 9	## 2. Functional requirements      (numbered <MOD>-FR-n, each tagged with requirement IDs)
> 10	## 3. Business rules               (<MOD>-BR-n; any ambiguous rule = read from policy key, cite Q-ID, never hard-code)
> 11	## 4. Data model                   (exact Postgres DDL: tables, columns, types, constraints, indexes; money = bigint paise; dates = date; times = time … [+1800 chars]

> **tool result** 1	# Dabba
> 2	
> 3	Home-cooked meal subscription platform: customer, cook, rider, admin apps + one API.
> 4	
> 5	## Read first
> 6	- `docs/requirements.md` (IDs), `docs/architecture.md` (ADRs, modules), `open-questions.md`.
> 7	- Module spec: `docs/specs/<module>.md`; test cases: `docs/tests/<module>.md`.
> 8	- Work tracking: `task.md` (update status when you finish a task). Plan: `plan.md`.
> 9	
> 10	## Non-negotiables
> 11	- Never overbook a cook: capacity only via `capacity.reserve/release` (atomic SQL + CHECK).
> 12	- Money: integer paise, ledger only, append-only, entries sum to 0, corrections by reversal.
> 13	 … [+691 chars]

> **tool result** 1	# Dabba — Architecture (Phase 1 research + Phase 2 modules)
> 2	
> 3	## ADRs
> 4	
> 5	**ADR-01 Modular monolith API, four SPA clients.** One Fastify API (TypeScript) with strict module boundaries; four Vite+React apps. Reason: one source of business logic (capacity, ledger) across four interfaces; a 3-person ops team does not need microservices; modules can be extracted later.
> 6	
> 7	**ADR-02 PostgreSQL; PGlite for dev/test.** Production: Postgres 16 via `DATABASE_URL` (`pg` pool). Dev + tests: `@electric-sql/pglite` (real Postgres compiled to WASM, in-process) — zero install, same SQL. Thin `Db` inte … [+7935 chars]

> **tool result** 1	# Open Questions
> 2	
> 3	Status: OPEN unless noted. Every placeholder default lives in the `policies` table (versioned, editable by admin) — not in code. Defaults are chosen to be conservative and reversible; none should be treated as agreed business rules.
> 4	
> 5	| ID | Question | Evidence | Placeholder default (policy key) | Impact if wrong | Owner |
> 6	|----|----------|----------|-----------------------------|-----------------|-------|
> 7	| Q1 | Launch scale: 50 or 2,000 subscribers? 15 cooks? | T18 — founder and ops disagree | Architecture sized for 2,000 subs / 100 cooks / 50 riders per city.  … [+5496 chars]

> **tool result** 1	# Dabba — Requirements (Phase 1)
> 2	
> 3	Source: `docs/discovery/transcript.txt` (discovery call, ~5 min, cut off early) + product brief.
> 4	Speakers: Aniruddha (founder/product), Rahul (operations), Mitul (delivery), Shatakshi (finance), Vandith (us).
> 5	
> 6	## 1. Transcript facts (evidence)
> 7	
> 8	| # | Fact | Who | Time |
> 9	|---|------|-----|------|
> 10	| T1 | Home cooks (aunties, retired people) sell to office workers/students | Aniruddha | 00:15 |
> 11	| T2 | Monthly subscription, paid in advance | Aniruddha | 00:44 |
> 12	| T3 | Skip day, pause for holidays, deliver to other office "as long as they … [+10279 chars]

- `Write` /Users/coditas/Documents/AI Engineer/session 4 /docs/specs/devops.md

> **tool result** File created successfully at: /Users/coditas/Documents/AI Engineer/session 4 /docs/specs/devops.md (file state is current in your context — no need to Read it back)

- `Write` /Users/coditas/Documents/AI Engineer/session 4 /docs/tests/devops.md

> **tool result** File created successfully at: /Users/coditas/Documents/AI Engineer/session 4 /docs/tests/devops.md (file state is current in your context — no need to Read it back)

- `Bash` Count lines of written docs

> **tool result** 204 docs/specs/devops.md
>       40 docs/tests/devops.md
>      244 total

- `Bash` Trim P0 markers to ~30 percent

> **tool result** 13
> [This command modified 1 file you've previously read: docs/tests/devops.md. Call Read before editing.]

### Assistant · 2026-12-16 09:16:36

I wrote both docs. No code was written, and `open-questions.md` is unchanged.

**Files written**
- `/Users/coditas/Documents/AI Engineer/session 4 /docs/specs/devops.md` (204 lines). It follows the template headings, with section 4 renamed "Environments & config" and section 5 renamed "Pipelines & infrastructure". It has requirements DEV-FR-1..11, rules DEV-BR-1..8 and acceptance criteria DEV-AC-1..12.
- `/Users/coditas/Documents/AI Engineer/session 4 /docs/tests/devops.md` has 35 test cases (DEV-T-01..35). 12 are marked P0, about a third. They cover every scenario you listed: config fail-fast, migration checksum and concurrency, the job lock, healthz/readyz, log redaction, non-root containers, SPA fallback and CI gates. They also test DB grants, CORS and rate limits, seed safety and the restore drill.

**Choices I made that you might not expect**
- **Migration order** comes from an explicit manifest, `apps/api/src/migrations.manifest.ts`, ordered by module dependency and then by file number. This keeps the order fixed and reviewable.
- **Startup doesn't migrate in prod.** The API only checks, and `/readyz` returns 503 with `MIGRATIONS_PENDING` if the database is behind the code. Local runs and tests migrate automatically.
- **Rollback never undoes the database.** Every migration must be expand/contract, so the previous image always works against the current schema.
- **Job single-run** uses a non-blocking advisory lock per job. It also needs a new `job_runs` table with `UNIQUE(job, business_date)`, which the spec defines. The business tables keep their own idempotency, so a lock bug still can't double-charge.
- **Production deploys the exact image tested on staging**, never rebuilt, behind a GitHub Environment that needs one approver.
- **Extra env vars beyond your list:** `APP_ENV`, `ALLOW_MOCK_PROVIDERS` (staging only), `METRICS_TOKEN`, `JWT_SECRET_PREVIOUS` (for rotating the secret) and the optional `DATABASE_DIRECT_URL`. `TZ` is forced to UTC; business dates use `BUSINESS_TZ=Asia/Kolkata`.

**Files the implementation should create**
- API core:
  - `apps/api/src/core/config.ts`
  - `apps/api/src/core/migrate.ts`
  - `apps/api/src/core/health.ts`
  - `apps/api/src/core/logger.ts`
  - `apps/api/src/migrations.manifest.ts`
  - `apps/api/src/migrate.ts` (CLI entry, built to `dist/migrate.js`)
  - a `job_runs` migration in `apps/api/src/core/sql/`
- Jobs and seed:
  - `apps/api/src/jobs/runner.ts`
  - `apps/api/src/seed.ts`
- Containers:
  - `apps/api/Dockerfile`
  - `infra/docker/spa.Dockerfile`
  - `infra/nginx/spa.conf` (an envsubst template)
  - `docker-compose.yml`
  - `.env.compose`
- Database: `infra/db/roles.sql`
- Repo config:
  - `.env.example`
  - `.gitleaks.toml`
  - `audit-allowlist.json`
  - `renovate.json` (or `.github/dependabot.yml`)
- Workflows:
  - `.github/workflows/ci.yml`
  - `.github/workflows/deploy.yml`
  - `.github/workflows/reseed-staging.yml`
- Runbooks:
  - `docs/runbooks/release.md`
  - `docs/runbooks/restore-drill-log.md`
- `package.json` scripts: `typecheck`, `lint`, `test:integration`, and `migrate` / `seed` on the api package.

**New open questions** (listed in spec section 11 as DQ1–DQ6)
- **DQ1:** Which hosting provider and secret manager?
- **DQ2:** Which uptime/paging tool, and who is on call from the 3-person ops team?
- **DQ3:** Does finance accept RPO ≤ 5 min / RTO ≤ 2 h? These figures are my assumption.
- **DQ4:** Should deploys be frozen during the lunch delivery window (10:00–14:00 IST)?
- **DQ5:** Will prod use a connection pooler like PgBouncer? In transaction mode it breaks the session advisory locks, so jobs and migrations would need a direct connection.
- **DQ6:** What log retention period, and what PII and data-residency rules apply (India's DPDP Act)?
