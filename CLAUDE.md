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
- Node/pnpm not on default PATH in agent shells: prefix commands with `export PATH="$HOME/.nvm/versions/node/v24.13.0/bin:$PATH";`
- Real-Postgres tests: `TEST_PG_URL=postgres://dabba:dabba@localhost:5432/dabba_test` (local role created for this project).
- Contracts: `docs/contracts.md` (canonical service signatures, events, table ownership). Security: `docs/specs/security-addendum.md` overrides specs.
