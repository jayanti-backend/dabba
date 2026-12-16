# Dabba

Home-cooked meal subscription platform: customer, cook, rider, admin apps + one API.

## Read first
- `docs/requirements.md` (IDs), `docs/architecture.md` (ADRs, modules), `open-questions.md`.
- Module spec: `docs/specs/<module>.md`; test cases: `docs/tests/<module>.md`.
- Work tracking: `task.md` (update status when you finish a task). Plan: `plan.md`.

## Non-negotiables
- Never overbook a cook: capacity only via `capacity.reserve/release` (atomic SQL + CHECK).
- Money: integer paise, ledger only, append-only, entries sum to 0, corrections by reversal.
- Customer charged only for DELIVERED meals.
- Ambiguous business rules come from `policy.get(key)`, never hard-coded (see open-questions.md).
- Modules talk via `service.ts` exports only. Every admin mutation writes `audit_log` in same tx.
- Order not delivered must never be marked fulfilled.

## Commands
- `pnpm i` · `pnpm test` · `pnpm -F api dev` · `pnpm -F <app> dev` (customer|cook|rider|admin)
- Dev DB = PGlite in-process (no install). Prod = `DATABASE_URL` Postgres.

## Conventions
- Paths contain a trailing space in the repo folder name — quote them.
- Commit per task: `<type>(<module>): <summary> [T-ID]`. Review fixes in separate commits.
