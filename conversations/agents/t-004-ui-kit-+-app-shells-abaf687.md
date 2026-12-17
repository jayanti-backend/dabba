# Agent: T-004 UI kit + app shells

Source: `agent-abaf687ce61b33b1b.jsonl`

## User · 2026-12-17 05:47:45

You are the Frontend Tech Lead implementing task T-004 of "Dabba" (home-cooked meal subscriptions; 4 apps). You work in an isolated git worktree (your cwd). Commit on your branch: `feat(ui): ... [T-004]` + blank line + `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. No push.

Shell: prefix every command with `export PATH="$HOME/.nvm/versions/node/v24.13.0/bin:$PATH";`. Run `pnpm i` first.

Read: CLAUDE.md, task.md (T-004), docs/specs/ui-system.md, docs/reviews/design-ui.md IF it exists (apply its token/a11y fixes), skim design.html <style> block for the established look (reuse its token values/classes so apps match the design board), docs/specs/app-*.md §screens only for routes, docs/specs/security-addendum.md SEC-05 (access token in memory only; refresh via httpOnly cookie).

Another agent is concurrently creating packages/shared and packages/api-client — DO NOT create those. Reference them as workspace deps `@dabba/shared` and `@dabba/api-client` only where needed... to avoid a broken build before merge, instead create a tiny local `src/lib/api.ts` in each app that wraps fetch (will be swapped later) — do not depend on those packages yet.

Build:
- packages/ui (`@dabba/ui`, exports TS source via package.json "exports": "./src/index.ts"): tokens.css (CSS variables from ui-system/design.html), base.css (reset, focus-visible, reduced motion), React components: Button (variants primary/secondary/danger/ghost, size md/lg for cook/rider ≥48px), IconButton, Field (label, hint, error, aria-describedby), Select, Checkbox, Chip (diet/status), Badge, Banner (info/warn/error/success, role=status/alert), Card, Tabs (keyboard), Stepper (number +/-), Table (admin), EmptyState, Skeleton, Spinner, Dialog/Sheet (focus trap, Esc), SyncBar (aria-live polite), Money (₹ from paise, no floats), DeadlineNote, AppHeader, BottomNav, Page layout. Vitest + @testing-library/react + jsdom tests for a11y-critical behaviour (labels, Dialog focus trap, Tabs keys, Money formatting, SyncBar live region).
- apps/customer, apps/cook, apps/rider, apps/admin: Vite 6 + React 19 + react-router 7 + TS. Each: index.html (lang, viewport, theme-color), main.tsx, App with routes for its screens per app spec (placeholder pages with heading + EmptyState, real layout/nav), auth: OTP login page (phone → code; admin also TOTP step) calling `POST /api/v1/auth/otp/request`, `/auth/otp/verify` via src/lib/api.ts (access token kept in memory store, refresh with `credentials:'include'` + header `X-Dabba-Client: 1`), protected route wrapper, vite dev proxy `/api` → http://localhost:3000. Ports: customer 5173, cook 5174, rider 5175, admin 5176. Cook app: i18n string table (en + hi stub) with `t()`; large targets. Rider: add `public/manifest.webmanifest` and placeholder `src/sw.ts` registration hook (offline logic comes in T-403). Admin: desktop layout with sidebar.
- Each app: scripts dev/build/preview/test/typecheck; one smoke test rendering login.
- Must pass: `pnpm -r typecheck`, `pnpm -r build` for the 4 apps, `pnpm -r test` for ui + apps.
Update task.md row T-004 Status → review. Commit. Reply: branch, commit hash, component list, anything deferred.

- `Bash` Explore repo layout and configs

> **tool result** .
> ..
> .git
> .gitignore
> .prettierrc
> CLAUDE.md
> conversations
> design.html
> docs
> eslint.config.js
> open-questions.md
> package.json
> plan.md
> pnpm-lock.yaml
> pnpm-workspace.yaml
> task.md
> tsconfig.base.json
> {
>   "name": "dabba",
>   "private": true,
>   "type": "module",
>   "packageManager": "pnpm@10.12.1",
>   "engines": { "node": ">=22" },
>   "scripts": {
>     "test": "pnpm -r --if-present test",
>     "typecheck": "pnpm -r --if-present typecheck",
>     "lint": "pnpm -r --if-present lint",
>     "build": "pnpm -r --if-present build",
>     "test:integration": "pnpm -F api test:integration"
>   },
>   "devDependencies": {
>     " … [+2872 chars]

- `Bash` Read ui-system spec and security addendum

> **tool result** # UI System — Specification
> Requirements covered: NFR-07, NFR-08, RID-06 (sync status UI), CUS-08 (deadline display)
> Open questions touched: Q12 (time window display), new UQ-01..UQ-03 (see end)
> Package: `packages/ui` (CSS variables + React components). No CSS framework (architecture.md Stack).
> 
> ## 1. Purpose
> One shared, brand-neutral, warm visual language for the four apps (customer, cook, rider, admin), accessible to WCAG 2.1 AA, with a large-target "simple" density for cook and rider apps.
> 
> ## 2. Design principles
> | # | Principle | Applies to |
> |---|-----------|-----------|
> | P1 | Warm, hom … [+10454 chars]

- `Bash` Read design.html style block

> **tool result** 7:<style>
> 8-/* ===== Tokens (docs/specs/ui-system.md §3) ===== */
> 9-:root{
> 10-  --bg:#FFF9F2; --surface:#FFFFFF; --surface-alt:#FBEFE0; --text:#2B1D14; --text-muted:#6B5545;
> 11-  --primary:#B4441B; --primary-strong:#93360F; --accent:#E9A23B;
> 12-  --success:#2E6B30; --success-bg:#E7F3E8; --success-chip:#205C25;
> 13-  --warning-text:#7A4E00; --warning-bg:#FFF1D6;
> 14-  --danger:#B3261E; --danger-text:#8C1D18; --danger-bg:#FDECEA;
> 15-  --info:#1E5A8A; --info-text:#1B4F78; --info-bg:#E6F0F8;
> 16-  --conflict-text:#4A3B8C; --conflict-bg:#EEEBFA;
> 17-  --border:#8C7462; --divider:#E3D3C1;
> 18-  --s1:4px; … [+13073 chars]

- `Bash` Rest of styles and app spec screens

> **tool result** @keyframes shimmer{from{background-position:200% 0}to{background-position:-200% 0}}
> .spin{width:40px;height:40px;border:4px solid var(--divider);border-top-color:var(--primary);border-radius:50%;animation:rot 1s linear infinite}
> @keyframes rot{to{transform:rotate(360deg)}}
> .empty{display:flex;flex-direction:column;align-items:center;text-align:center;gap:var(--s3);padding:var(--s6) var(--s4);margin:auto 0}
> .empty .ic{width:72px;height:72px;border-radius:50%;background:var(--surface-alt);display:grid;place-items:center;color:var(--primary)}
> .empty .ic .i{width:36px;height:36px}
> .kv{display:grid … [+11884 chars]

- `Bash` Extract screen tables (truncated)

> **tool result** === admin
> ## 5. Screens & routes
> Endpoints prefixed `/api/v1`. Scope column: O = ops, F = finance.
> 
> | Route | Scope | Purpose / data | Actions | Endpoints | Empty / Loading / Error |
> |-------|-------|----------------|---------|-----------|-------------------------|
> | `/login` | — | OTP | Send, verify | ⇢ `POST identity/otp/request`, `POST identity/otp/verify` | non-admi
> | `/` Dashboard | O,F | ADM-01 tiles (each links to filtered list) + exception queue panel (right) | Change da
> | `/exceptions` | O | Full queue table: severity, type (cook_unavailable, no_replacement, prep_late, pickup_la
> | `/c … [+9648 chars]

- `Bash` Check auth contract

> **tool result** 94:- `cook.pending_verification`, `cook.kitchen_changed` and OTP abuse are not alerts. They go to the admin inbox through `notifyAdmins('ops', …)`.
> 108:- **Identity never calls notifications.** OTP abuse emits the event `identity.otp_abuse_suspected`; ops listens and calls `notifyAdmins`. This breaks the cycle notifications → identity → notifications (see §6).
> 112:- Phone is always verified, because login is by OTP only. `User` has no `phoneVerified` field, and growth's `PHONE_UNVERIFIED` check is always false.
> 296:| identity | `users`, `otp_challenges`, `auth_sessions`, `user_devices`, `addre … [+989 chars]

- `Bash` Find token/cookie rules

> **tool result** docs/specs/security-addendum.md:9:| 03 High | identity | Admin login = phone OTP **+ TOTP** (RFC 6238, secret encrypted with `DATA_KEY`; enrolment at first login). Admin sessions: access 15 min, refresh absolute 12 h, idle 30 min. Every authenticated request re-checks user `status` and current scopes from DB (no trust in stale JWT claims for admins; for others status check). |
> docs/specs/security-addendum.md:11:| 05 High | identity, apps, devops | Refresh token only in cookie `dabba_rt`: `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth`. Access token in memory only (not localStorage). CSR … [+546 chars]

- `Bash` Identity endpoint paths

> **tool result** 123:| POST | /auth/otp/request | public | `{phone}` (10-digit or +91; normalised) | `{challengeId, expiresAt, resendAfterSec}` | VALIDATION_FAILED, RATE_LIMITED |
> 124:| POST | /auth/otp/verify | public | `{challengeId, code, deviceFingerprint, signupRole?}` | `{accessToken, refreshToken, user, isNew}` | OTP_INVALID, OTP_EXPIRED, OTP_ATTEMPTS_EXCEEDED, SIGNUP_ROLE_REQUIRED, ROLE_CONFLICT, USER_BLOCKED, RATE_LIMITED |
> 125:| POST | /auth/refresh | public | `{refreshToken}` | `{accessToken, refreshToken}` | REFRESH_INVALID, REFRESH_REUSED, USER_BLOCKED |
> 126:| POST | /auth/logout | any | `{refresh … [+58 chars]

- `Bash` TOTP and error envelope references

> **tool result** docs/specs/security-addendum.md:9:| 03 High | identity | Admin login = phone OTP **+ TOTP** (RFC 6238, secret encrypted with `DATA_KEY`; enrolment at first login). Admin sessions: access 15 min, refresh absolute 12 h, idle 30 min. Every authenticated request re-checks user `status` and current scope
> docs/reviews/design-security.md:11:| SEC-03 | High | ADR-07, identity.md IDN-BR-4/5 §11, app-admin.md §4, UQ-13, ops.md NQ-O4 | Admin and finance logins use SMS OTP as the only factor (SIM-swap risk). Admins get the same 30-day refresh token as customers. The per-request status check is "MAY", so

- `Bash` Error envelope format

> **tool result** (Bash completed with no output)

- `Bash` Error format, install deps

> **tool result** ╰──────────────────────────────────────────────────────────────────────────────╯
> 
> Done in 2.3s using pnpm v10.12.1
> v24.13.0
> 10.12.1

- `Bash` Check latest package versions

> **tool result** react 19.3.1
> react-dom 19.3.1
> @types/react 19.3.4
> @types/react-dom 19.3.0
> react-router 8.5.5
> vite@6 vite@6.4.6 '6.4.6'
> @vitejs/plugin-react 6.3.1
> @testing-library/react 16.3.3
> @testing-library/dom 10.4.2
> @testing-library/user-event 14.6.15
> @testing-library/jest-dom 8.0.0
> jsdom 31.3.0
> axe-core 4.14.1
> eslint-plugin-jsx-a11y 6.10.2

- `Bash` Check installed vitest and versions

> **tool result** vitest
> @vitest+expect@3.2.7
> @vitest+mocker@3.2.7_vite@7.3.8_@types+node@22.20.8_
> @vitest+pretty-format@3.2.7
> @vitest+runner@3.2.7
> @vitest+snapshot@3.2.7
> @vitest+spy@3.2.7
> @vitest+utils@3.2.7
> vite@7.3.8_@types+node@22.20.8
> vitest@3.2.7_@types+node@22.20.8
> react-router@7.18.8 '7.18.8'
> @vitejs/plugin-react@4.7.0 '4.7.0'

### Assistant · 2026-12-17 05:50:26

Now writing the ui package.

- `Bash` Create ui package scaffolding

> **tool result** (Bash completed with no output)

### Assistant · 2026-12-17 05:50:34

Now the CSS.

- `Write` /Users/coditas/Documents/AI Engineer/session 4 /.claude/worktrees/agent-abaf687ce61b33b1b/packages/ui/src/tokens.css

- `Write` /Users/coditas/Documents/AI Engineer/session 4 /.claude/worktrees/agent-abaf687ce61b33b1b/packages/ui/src/base.css

- `Write` /Users/coditas/Documents/AI Engineer/session 4 /.claude/worktrees/agent-abaf687ce61b33b1b/packages/ui/src/styles.css

> **tool result** File created successfully at: /Users/coditas/Documents/AI Engineer/session 4 /.claude/worktrees/agent-abaf687ce61b33b1b/packages/ui/src/tokens.css (file state is current in your context — no need to Read it back)

> **tool result** File created successfully at: /Users/coditas/Documents/AI Engineer/session 4 /.claude/worktrees/agent-abaf687ce61b33b1b/packages/ui/src/base.css (file state is current in your context — no need to Read it back)

> **tool result** File created successfully at: /Users/coditas/Documents/AI Engineer/session 4 /.claude/worktrees/agent-abaf687ce61b33b1b/packages/ui/src/styles.css (file state is current in your context — no need to Read it back)

- `Write` /Users/coditas/Documents/AI Engineer/session 4 /.claude/worktrees/agent-abaf687ce61b33b1b/packages/ui/src/components.css

> **tool result** File created successfully at: /Users/coditas/Documents/AI Engineer/session 4 /.claude/worktrees/agent-abaf687ce61b33b1b/packages/ui/src/components.css (file state is current in your context — no need to Read it back)

- `Bash` Write ui helpers

> **tool result** (Bash completed with no output)

- `Write` /Users/coditas/Documents/AI Engineer/session 4 /.claude/worktrees/agent-abaf687ce61b33b1b/packages/ui/src/Icon.tsx

> **tool result** File created successfully at: /Users/coditas/Documents/AI Engineer/session 4 /.claude/worktrees/agent-abaf687ce61b33b1b/packages/ui/src/Icon.tsx (file state is current in your context — no need to Read it back)

- `Bash` Write Button, Field, Chip, Banner, Card

> **tool result** (Bash completed with no output)

- `Bash` Write Tabs, Stepper, Table, Feedback

> **tool result** (Bash completed with no output)

- `Bash` Write Dialog, SyncBar, Money, DeadlineNote

> **tool result** (Bash completed with no output)

- `Bash` Write layout components

> **tool result** 87:  const showSendNow = onSendNow && (state.kind === 'offline' || state.kind === 'retrying') ;

- `Bash` Fix small issues

> **tool result** SyncBar.tsx:87:  const showSendNow = onSendNow && (state.kind === 'offline' || state.kind === 'retrying');

- `Write` /Users/coditas/Documents/AI Engineer/session 4 /.claude/worktrees/agent-abaf687ce61b33b1b/packages/ui/src/components/OtpLogin.tsx

- `Write` /Users/coditas/Documents/AI Engineer/session 4 /.claude/worktrees/agent-abaf687ce61b33b1b/packages/ui/src/index.ts

> **tool result** File created successfully at: /Users/coditas/Documents/AI Engineer/session 4 /.claude/worktrees/agent-abaf687ce61b33b1b/packages/ui/src/components/OtpLogin.tsx (file state is current in your context — no need to Read it back)

> **tool result** File created successfully at: /Users/coditas/Documents/AI Engineer/session 4 /.claude/worktrees/agent-abaf687ce61b33b1b/packages/ui/src/index.ts (file state is current in your context — no need to Read it back)

- `Bash` Write money and contrast tests

> **tool result** (Bash completed with no output)

- `Write` /Users/coditas/Documents/AI Engineer/session 4 /.claude/worktrees/agent-abaf687ce61b33b1b/packages/ui/src/components.test.tsx

> **tool result** File created successfully at: /Users/coditas/Documents/AI Engineer/session 4 /.claude/worktrees/agent-abaf687ce61b33b1b/packages/ui/src/components.test.tsx (file state is current in your context — no need to Read it back)

- `Bash` Install, typecheck and test ui

> **tool result** │   to run scripts.                                                            │
> │                                                                              │
> ╰──────────────────────────────────────────────────────────────────────────────╯
> 
> Done in 15.5s using pnpm v10.12.1
> 
> > @dabba/ui@0.0.0 typecheck /Users/coditas/Documents/AI Engineer/session 4 /.claude/worktrees/agent-abaf687ce61b33b1b/packages/ui
> > tsc --noEmit -p tsconfig.json
> 
> 
>  FAIL  src/tokens.test.ts [ src/tokens.test.ts ]
> TypeError: The URL must be of scheme file
>  ❯ src/tokens.test.ts:5:26
>       3| import { fileURLToPath } from  … [+1345 chars]

- `Bash` Fix tests and rerun

> **tool result** ✓ src/money.test.ts (10 tests) 7ms
>  ✓ src/components.test.tsx (14 tests) 619ms
> 
>  Test Files  3 passed (3)
>       Tests  49 passed (49)
>    Start at  11:47:22
>    Duration  3.60s (transform 253ms, setup 1.46s, collect 639ms, tests 633ms, environment 1.93s, prepare 824ms)
> [This command modified 1 file you've previously read: packages/ui/src/components.test.tsx. Call Read before editing.]

### Assistant · 2026-12-17 06:17:28

Now the apps. Shared-per-app infrastructure first (written once, copied to each app).

- `Bash` Write common per-app template files

> **tool result** src
> tsconfig.json
> vitest.config.ts
> 
> ./src:
> RequireAuth.tsx
> RouterLink.tsx
> lib
> test
> vite-env.d.ts
> 
> ./src/lib:
> api.ts
> session.ts
> 
> ./src/test:
> setup.ts

- `Bash` Find bottom nav definitions

> **tool result** docs/specs/app-cook.md:50:Bottom nav (icon + label): Today · Menu · Capacity · Earnings · More. "I can't cook" is a persistent big button on Today and Capacity.
> design.html:305:  <p>Mobile-first PWA, <code>standard</code> density (44 px targets, 16 px body). Bottom nav: Home · Calendar · Discover · Wallet · Profile. Deadlines always come from the server and are shown as day + time (P4, P5).</p>
> aria-label="Customer app"
> </svg>Home
> </svg>Calendar
> </svg>Discover
> </svg>Wallet
> </svg>Profile
> aria-label="Customer: Cook profile with menu and capacity"
> aria-label="Back to cooks"
> </svg>
> aria-label="Cus … [+578 chars]

- `Bash` Rider and admin nav in design

> **tool result** 1076:    <nav class="bnav" aria-label="Rider app"><button aria-current="page"><svg class="i" aria-hidden="true"><use href="#i-list"/></svg>Route</button><button><svg class="i" aria-hidden="true"><use href="#i-sync"/></svg>Sync · 3</button><button><s
> 1200:    <nav class="bnav" aria-label="Rider app"><button><svg class="i" aria-hidden="true"><use href="#i-list"/></svg>Route</button><button aria-current="page"><svg class="i" aria-hidden="true"><use href="#i-sync"/></svg>Sync · 1</button><button><s
> 1223:    <nav class="bnav" aria-label="Rider app"><button><svg class="i" aria-hidden="true"><use hre … [+632 chars]

- `Bash` Rider nav labels

> **tool result** </svg>Route
> </svg>Sync · 3
> </svg>Boxes
> </svg>Me

- `Bash` Write common login, errors, placeholder

> **tool result** ok

- `Bash` Scaffold four apps from template

> **tool result** apps/admin/index.html
> apps/admin/package.json
> apps/admin/src/RequireAuth.tsx
> apps/admin/src/RouterLink.tsx
> apps/admin/src/lib/api.ts
> apps/admin/src/lib/errors.ts
> apps/admin/src/lib/session.ts
> apps/admin/src/pages/LoginPage.tsx
> apps/admin/src/pages/Placeholder.tsx
> apps/admin/src/test/setup.ts
> apps/admin/src/vite-env.d.ts
> apps/admin/tsconfig.json
> apps/admin/vite.config.ts
> apps/admin/vitest.config.ts
> apps/cook/index.html
> apps/cook/package.json
> apps/cook/src/RequireAuth.tsx
> apps/cook/src/RouterLink.tsx
> apps/cook/src/lib/api.ts
> apps/cook/src/lib/errors.ts
> apps/cook/src/lib/session.ts
> apps/cook/src/ … [+1031 chars]

- `Bash` Write customer app sources

> **tool result** (Bash completed with no output)

- `Bash` Install and verify customer app

> **tool result** WARN  deprecated eslint@9.39.5: This version is no longer supported. Please see https://eslint.org/version-support for other options.
> packages/ui                              |  WARN  deprecated @testing-library/jest-dom@6.10.0
>  WARN  1 deprecated subdependencies found: whatwg-encoding@3.1.1
> (node:57481) [DEP0169] DeprecationWarning: `url.parse()` behavior is not standardized and prone to errors that have security implications. Use the WHATWG URL API instead. CVEs are not issued for `url.parse()` vulnerabilities.
> (Use `node --trace-deprecation ...` to show where the warning was created)
> ╭ Warn … [+1035 chars]

- `Bash` Write cook app with i18n, verify

> **tool result** > @dabba/cook@0.0.0 typecheck /Users/coditas/Documents/AI Engineer/session 4 /.claude/worktrees/agent-abaf687ce61b33b1b/apps/cook
> > tsc --noEmit -p tsconfig.json
> 
> 
> > @dabba/cook@0.0.0 test /Users/coditas/Documents/AI Engineer/session 4 /.claude/worktrees/agent-abaf687ce61b33b1b/apps/cook
> > vitest run
> 
> 
>  RUN  v3.2.7 /Users/coditas/Documents/AI Engineer/session 4 /.claude/worktrees/agent-abaf687ce61b33b1b/apps/cook
> 
>  ✓ src/App.test.tsx (4 tests) 195ms
> 
>  Test Files  1 passed (1)
>       Tests  4 passed (4)
>    Start at  11:50:37
>    Duration  2.84s (transform 270ms, setup 421ms, collect 461ms, tests  … [+40 chars]

- `Bash` Write rider app, verify

> **tool result** > @dabba/rider@0.0.0 typecheck /Users/coditas/Documents/AI Engineer/session 4 /.claude/worktrees/agent-abaf687ce61b33b1b/apps/rider
> > tsc --noEmit -p tsconfig.json
> 
> > vitest run
> 
> 
>  RUN  v3.2.7 /Users/coditas/Documents/AI Engineer/session 4 /.claude/worktrees/agent-abaf687ce61b33b1b/apps/rider
> 
>  ✓ src/App.test.tsx (3 tests) 116ms
> 
>  Test Files  1 passed (1)
>       Tests  3 passed (3)
>    Start at  11:51:15
>    Duration  1.99s (transform 201ms, setup 272ms, collect 324ms, tests 116ms, environment 550ms, prepare 204ms)

- `Bash` Write admin app, verify

> **tool result** 19:  afterEach(() => {
> 20-    vi.unstubAllGlobals();
> 21-    vi.restoreAllMocks();
> 22-  });
> 
> > @dabba/admin@0.0.0 typecheck /Users/coditas/Documents/AI Engineer/session 4 /.claude/worktrees/agent-abaf687ce61b33b1b/apps/admin
> > tsc --noEmit -p tsconfig.json
> 
> 
> > @dabba/admin@0.0.0 test /Users/coditas/Documents/AI Engineer/session 4 /.claude/worktrees/agent-abaf687ce61b33b1b/apps/admin
> > vitest run
> 
> 
>  RUN  v3.2.7 /Users/coditas/Documents/AI Engineer/session 4 /.claude/worktrees/agent-abaf687ce61b33b1b/apps/admin
> 
>  ✓ src/App.test.tsx (2 tests) 384ms
> 
>  Test Files  1 passed (1)
>       Tests  2 passed  … [+137 chars]

- `Bash` Add grow class, install a11y lint plugins

> **tool result** 266:.grow {
> 267-  flex: 1;
> 268-  min-width: 0;
> 269-}
> (node:58435) [DEP0169] DeprecationWarning: `url.parse()` behavior is not standardized and prone to errors that have security implications. Use the WHATWG URL API instead. CVEs are not issued for `url.parse()` vulnerabilities.
> (Use `node --trace-deprecation ...` to show where the warning was created)
> Done in 17.3s using pnpm v10.12.1
> [This command modified 1 file you've previously read: packages/ui/src/components.css. Call Read before editing.]

- `Bash` Configure a11y lint and run it

> **tool result** == packages/ui
> 
> /Users/coditas/Documents/AI Engineer/session 4 /.claude/worktrees/agent-abaf687ce61b33b1b/packages/ui/src/components/Dialog.tsx
>   61:6  warning  React Hook useEffect has a missing dependency: 'initialFocusRef'. Either include it or remove the dependency array                                                                                 react-hooks/exhaustive-deps
>   94:5  error    Avoid non-native interactive elements. If using native HTML is not possible, add an appropriate role and support for tabbing, mouse, keyboard, and touch inputs to an interactive content element  jsx- … [+410 chars]

- `Bash` Fix lint findings

> **tool result** SyncBar.tsx:84:  }, [attentionCount, text]);
> Dialog.tsx:62:    // eslint-disable-next-line react-hooks/exhaustive-deps
> Dialog.tsx:97:      role="presentation"

- `Bash` Run full workspace checks

> **tool result** Scope: 5 of 6 workspace projects
> packages/ui typecheck$ tsc --noEmit -p tsconfig.json
> packages/ui typecheck: Done
> apps/admin typecheck$ tsc --noEmit -p tsconfig.json
> apps/cook typecheck$ tsc --noEmit -p tsconfig.json
> apps/customer typecheck$ tsc --noEmit -p tsconfig.json
> apps/rider typecheck$ tsc --noEmit -p tsconfig.json
> apps/customer typecheck: Done
> apps/rider typecheck: Done
> apps/admin typecheck: Done
> apps/cook typecheck: Done
> === BUILD
> apps/customer build: dist/index.html                   0.91 kB │ gzip:  0.54 kB
> apps/customer build: ✓ built in 1.55s
> apps/admin build: dist/index.html      … [+1364 chars]

- `Bash` Verify rider dist and test warnings

> **tool result** assets
> icon.svg
> index.html
> manifest.webmanifest
> sw.js
>  M eslint.config.js
>  M package.json
>  M pnpm-lock.yaml
> ?? apps/
> ?? packages/

- `Bash` Update task.md and commit

> **tool result** FE Lead | review |
> 789a151 feat(ui): @dabba/ui design system + customer/cook/rider/admin app shells [T-004]
> worktree-agent-abaf687ce61b33b1b

### Assistant · 2026-12-17 06:25:24

T-004 is done and committed on branch `worktree-agent-abaf687ce61b33b1b` as commit `789a151` (not pushed). Typecheck, build (all 4 apps), test (ui + apps) and lint all pass across the workspace. `task.md` T-004 is now `review`.

**Components in `@dabba/ui`** (exports TS source from `src/index.ts`; each app imports `@dabba/ui/styles.css` once):
- **Styles:** `tokens.css` (`--dabba-*` names from ui-system.md, values identical to design.html; `.simple` class switches to cook/rider density), `base.css` (reset, 3px focus ring, `.sr-only`, skip link, reduced motion), `components.css` (reuses design.html class names like `btn`, `chip`, `banner`, `side`, `bnav`, so board markup can be copied straight in).
- **Controls:** `Button` (primary/secondary/danger/ghost/success; md 44, lg 56, xl 64; loading sets `aria-busy`), `IconButton` (label required), `Field`, `Select`, `Checkbox`, `Stepper`, `Tabs` (arrow keys, Home/End).
- **Status:** `Chip`, `Badge`, `StatusChip`, `DietTag`, `AllergenChip`, `SyncBadge`, `Banner` (error uses `role=alert`, others `role=status`), `SyncBar` (polite status; a new conflict/failure is announced assertively once).
- **Content and feedback:** `Card`, `Table` (sortable headers with `aria-sort`), `EmptyState`, `Skeleton`, `Spinner`, `ErrorState`, `Dialog`/`Sheet` (focus trap, Esc closes, focus returns to the opener).
- **Money and time:** `Money` and `formatINR` (integer paise, Indian digit grouping, throws on floats); `DeadlineNote`, which renders "Change by Tue 22:00 · in 3h" in Asia/Kolkata time, turns to warning under 2h and to locked after the deadline.
- **Layout and login:** `AppHeader`, `BottomNav`, `SideNav`, `AppShell` (landmarks + skip link), `Page` (one h1, sets `document.title`, moves focus to the h1 on route change), `AuthCard`, `OtpLoginForm`.
- **Tests:** 49 in `packages/ui`, covering labels and `aria-describedby`, the Dialog focus trap, Tabs keys, Money formatting, the SyncBar live regions, an axe check, and a contrast check on every colour pair in `tokens.css` (all pass AA).

**Apps** (customer 5173, cook 5174, rider 5175, admin 5176):
- All four have routes for every screen in their app spec as placeholder pages, the real nav layout, a login guard that first tries a silent cookie refresh, and the `/api` proxy to :3000.
- `src/lib/api.ts` is per-app as you asked, with no dependency on `@dabba/shared` or `@dabba/api-client`. The access token is kept in memory only. `/auth/*` calls send the cookie and `X-Dabba-Client: 1`.
- **Cook:** large targets, an English/Hindi string table with `t()` and `tp()` (Hindi falls back to English for missing keys), `<html lang>` follows the chosen language, and a persistent "I can't cook" button on Today and Capacity.
- **Rider:** `manifest.webmanifest`, `public/sw.js` (no caching, no `skipWaiting`), a registration hook in `src/sw.ts` that only runs in production builds, and a SyncBar that shows when the device is offline.
- **Admin:** desktop sidebar layout, the Finance section hidden for users without the finance scope (display only; the server enforces it), and a below-1024px notice.
- One more change outside the task list: I added `eslint-plugin-jsx-a11y` and `eslint-plugin-react-hooks` to the root `eslint.config.js` so the "a11y lint passes" criterion in task.md can be checked.

**Assumptions to check against the API work:**
- **Admin TOTP endpoint:** no spec defines it. I assumed `/auth/otp/verify` returns `{totpRequired, totpChallengeId}` and the client then calls `POST /auth/totp/verify {totpChallengeId, code}`.
- **Error format:** also unspecified. The client reads `{error:{code,message}}`, or `code`/`message` at the top level.
- **Endpoint prefix:** the app specs say `identity/otp/*`, but I followed your brief and identity.md and used `/api/v1/auth/*`.
- **Login URL:** `/login/verify` redirects to `/login`, which handles both the phone and code steps.

**Deferred:**
- Admin TOTP enrolment on first login.
- Admin 2-minute session-timeout warning.
- Rider offline outbox, service-worker caching and real sync state (T-403).
- Swapping each app's `src/lib/api.ts` for `@dabba/api-client` once that package merges.
- The remaining ui-system.md components (`BigActionButton`, `DateStrip`/`Calendar`, `Toast`, `KpiTile`, `OfflineBanner`, `ConfirmDialog`, `Radio`/`Toggle`); I'd add them with the feature tasks that use them.
- A native-speaker review of the Hindi strings (open question UQ-01).
