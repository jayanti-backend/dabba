# 2026-12-16 Orchestrator log

## Phase 1–2
- Transcript (`docs/discovery/Dabba discovery call.docx`) converted to text; 19 facts extracted (requirements.md §1).
- Repo was empty; git initialised on `main`. No git remote configured → "push" not possible until user adds one.
- Toolchain: Node 24, pnpm, local Postgres running but no usable role, no Docker → ADR-02 PGlite for dev/test.
- Spike (scratchpad): 20 concurrent conditional UPDATEs vs capacity 5 → 5 succeed; ledger UPDATE blocked by trigger. ADR-03/04 validated.
- Ambiguities recorded as Q1–Q21 with placeholder policy defaults.

- Later: local Postgres superuser is `coditas`; created role `dabba`/`dabba` + DBs `dabba_dev`, `dabba_test` (localhost:5432). Concurrency P0 tests run against `TEST_PG_URL=postgres://dabba:dabba@localhost:5432/dabba_test` (PGlite is single-connection, cannot prove races). Skipped when env var unset.
- User: full autonomy, all permissions; no git remote → local commits.

## Phase 5–6 + M0 (2026-12-17)
- 3 spec agents stalled (watchdog); relaunched narrower: missing tests, notifications+ops, contracts reconciliation. Lesson: keep agent scope ≤2 modules, write files early.
- contracts.md: 42 mismatches resolved, 9 call cycles broken via events.
- Design security review: 1 Critical + 12 High → resolved by binding `docs/specs/security-addendum.md` (overrides specs). UI review agent running in parallel; fixes design.html directly.
- task.md written (M0–M5, 27 tasks). T-001 done by orchestrator. Node via nvm not on agent PATH → documented in CLAUDE.md.
- M0 launched in parallel worktrees: T-002/003 (BE core + shared + api-client), T-004 (UI kit + 4 shells), T-005 (DevOps).

## Phase 3–4
- User request: include DevOps operations in build → ADR-14 + DevOps Lead agent writing `docs/specs/devops.md`.
- 5 parallel agents: (identity, cooks, menus, capacity, discovery), (subscriptions, growth, orders, fulfilment), (delivery, containers, notifications, ops), (ledger, support), (4 client apps + ui-system).

## M0 progress (2026-12-17)
- T-004 merged (bfa14c6); typecheck + tests green on main. Critique: 1 High (apps log out on network error → offline rider sent to login) + 3 Medium; fix round 1 assigned to new agent.
- Agents hit weekly usage limit (resets 2026-12-20 06:30 IST); resumed T-002/003, T-005, T-004 fix from saved state. User stopped T-005 mid-run (runbooks pending; worktree branch `worktree-agent-a339f30…` keeps partial work).
- Transcripts exported to `conversations/session-orchestrator-transcript.md` + `conversations/agents/` via `scripts/export-conversations.py` (email/username redacted). Re-run at each milestone.
