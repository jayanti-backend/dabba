# Critique T-004 (UI kit + app shells)

Reviewer: independent critique agent. Base f9fe3d2 → 789a151.

| # | Sev | Location | Finding | Fix |
|---|-----|----------|---------|-----|
| 1 | High | apps/*/src/lib/api.ts:86, apps/*/src/RequireAuth.tsx:15 | `refreshSession()` clears session on thrown fetch (network error) → offline rider reload lands on /login; breaks RIDAPP-FR-3 | Clear only on 401/403; network failure → `unknown/offline` state; rider keeps cached session + offline UI |
| 2 | Medium | apps/admin nav | Finance nav fails open when `scopes` missing | Fail closed |
| 3 | Medium | packages/ui Dialog | Background not inert | `inert` on siblings / aria-modal |
| 4 | Medium | packages/ui Stepper | Focus lost when button disables at min/max | Keep focus on group/other button |
| 5 | Low | packages/ui SyncBar | `retrying` countdown updates polite live region every second | Announce state changes only |
| 6 | Low | packages/ui Money | Throws without error boundary | App-level ErrorBoundary |
| 7 | Low | RequireAuth | Drops query string from return path | Preserve `location.search` |

Status: fix round 1 assigned (new agent) for #1–#4, #7.

Round 1: fixed #1-#4, #7 in 984080a (fix agent stopped by user before rider tests; orchestrator added rider offline tests + verified: all app/ui tests green, typecheck + lint clean). #5, #6 Low deferred to T-401..T-404.
