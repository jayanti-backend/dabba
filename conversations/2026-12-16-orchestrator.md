# 2026-12-16 Orchestrator log

## Phase 1–2
- Transcript (`docs/discovery/Dabba discovery call.docx`) converted to text; 19 facts extracted (requirements.md §1).
- Repo was empty; git initialised on `main`. No git remote configured → "push" not possible until user adds one.
- Toolchain: Node 24, pnpm, local Postgres running but no usable role, no Docker → ADR-02 PGlite for dev/test.
- Spike (scratchpad): 20 concurrent conditional UPDATEs vs capacity 5 → 5 succeed; ledger UPDATE blocked by trigger. ADR-03/04 validated.
- Ambiguities recorded as Q1–Q21 with placeholder policy defaults.

- Later: local Postgres superuser is `coditas`; created role `dabba`/`dabba` + DBs `dabba_dev`, `dabba_test` (localhost:5432). Concurrency P0 tests run against `TEST_PG_URL=postgres://dabba:dabba@localhost:5432/dabba_test` (PGlite is single-connection, cannot prove races). Skipped when env var unset.
- User: full autonomy, all permissions; no git remote → local commits.

## Phase 3–4
- User request: include DevOps operations in build → ADR-14 + DevOps Lead agent writing `docs/specs/devops.md`.
- 5 parallel agents: (identity, cooks, menus, capacity, discovery), (subscriptions, growth, orders, fulfilment), (delivery, containers, notifications, ops), (ledger, support), (4 client apps + ui-system).
