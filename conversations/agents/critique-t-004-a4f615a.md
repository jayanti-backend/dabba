# Agent: Critique T-004

Source: `agent-a4f615aa9ecbef6f8.jsonl`

## User · 2026-12-17 06:26:16

Critique task T-004 (UI kit + 4 app shells) of Dabba. Repo: "/Users/coditas/Documents/AI Engineer/session 4 " (trailing space; quote paths). Diff: `git diff f9fe3d2 789a151 -- packages/ui apps eslint.config.js`. Check against task.md T-004 acceptance criteria, docs/specs/ui-system.md (tokens, a11y rules: 44px/56px targets, focus visible, aria-live), docs/specs/security-addendum.md SEC-05 (access token memory only, refresh cookie + X-Dabba-Client header, no localStorage tokens), docs/reviews/design-ui.md fixes. Look for: token storage leaks, a11y bugs in Dialog/Tabs/SyncBar, Money float handling, broken route guards, anything that blocks feature tasks. Write findings to docs/reviews/critique-T-004.md (one line each, severity-tagged) and reply with Critical/High findings only (or "none").

### Assistant · 2026-12-17 06:26:19

I'll start with the diff and the task spec. I won't write the report file, since my instructions say to return findings in my reply.

- `Bash` Show T-004 diff for UI packages, apps, eslint config

- `Read` /Users/coditas/Documents/AI Engineer/session 4 /task.md

> **tool result** <persisted-output>
> Output too large (208.3KB). Full output saved to: /Users/coditas/.claude/projects/-Users-coditas-Documents-AI-Engineer-session-4-/e03e7b81-7647-4539-ab56-9fe5fd3e8f9f/tool-results/b05euutne.txt
> 
> Preview (first 2KB):
>  apps/admin/index.html                       |  16 +
>  apps/admin/package.json                     |  33 +
>  apps/admin/src/App.test.tsx                 |  56 ++
>  apps/admin/src/App.tsx                      |  44 ++
>  apps/admin/src/Layout.tsx                   |  88 +++
>  apps/admin/src/RequireAuth.tsx              |  17 +
>  apps/admin/src/RouterLink.tsx              … [+1643 chars]

- `Read` /Users/coditas/Documents/AI Engineer/session 4 /docs/specs/ui-system.md

> **tool result** 1	# Dabba — Tasks
> 2	
> 3	Status: `todo` · `wip` · `review` · `done` · `blocked`. Owner = agent role. Branch `task/<ID>` (worktree). Spec = `docs/specs/<module>.md`, cases = `docs/tests/<module>.md`, contracts = `docs/contracts.md`.
> 4	"P0" = every P0 case in the module's test file automated and green. Every task: `pnpm test` green after merge, critique agent pass, orchestrator verification.
> 5	
> 6	## M0 Foundation
> 7	
> 8	| ID | Task | Module | Deps | Acceptance criteria | Tests | Owner | Status |
> 9	|----|------|--------|------|---------------------|-------|-------|--------|
> 10	| T-001 | Root workspac … [+8280 chars]

> **tool result** 1	# UI System — Specification
> 2	Requirements covered: NFR-07, NFR-08, RID-06 (sync status UI), CUS-08 (deadline display)
> 3	Open questions touched: Q12 (time window display), new UQ-01..UQ-03 (see end)
> 4	Package: `packages/ui` (CSS variables + React components). No CSS framework (architecture.md Stack).
> 5	
> 6	## 1. Purpose
> 7	One shared, brand-neutral, warm visual language for the four apps (customer, cook, rider, admin), accessible to WCAG 2.1 AA, with a large-target "simple" density for cook and rider apps.
> 8	
> 9	## 2. Design principles
> 10	| # | Principle | Applies to |
> 11	|---|-----------|----- … [+10916 chars]

- `Read` /Users/coditas/Documents/AI Engineer/session 4 /docs/specs/security-addendum.md

> **tool result** 1	# Security Addendum — binding resolutions of design review
> 2	
> 3	Source: `docs/reviews/design-security.md` (SEC-01..13 Critical/High). **This file overrides conflicting text in any module spec.** Implementers of the named modules must apply it; critique agents must check it.
> 4	
> 5	| SEC | Module(s) | Resolution (MVP) |
> 6	|-----|-----------|------------------|
> 7	| 01 Critical | delivery | Delivery OTP = 6 digits, stored as HMAC-SHA256(server secret `OTP_PEPPER`, orderId‖code). Max 3 failed verifications per order → order `proof_locked`, critical alert `failed_delivery` (subtype `otp_bruteforce` … [+4996 chars]

### Assistant · 2026-12-17 06:26:22

The diff is about 208KB, so I'll go file by file on the security-sensitive and a11y-sensitive parts. First the file list and the token-storage code.

- `Bash` List changed UI files and show customer auth/session code

> **tool result** apps/admin/index.html
> apps/admin/package.json
> apps/admin/src/App.test.tsx
> apps/admin/src/App.tsx
> apps/admin/src/Layout.tsx
> apps/admin/src/RequireAuth.tsx
> apps/admin/src/RouterLink.tsx
> apps/admin/src/config.ts
> apps/admin/src/lib/api.ts
> apps/admin/src/lib/errors.ts
> apps/admin/src/lib/session.ts
> apps/admin/src/main.tsx
> apps/admin/src/pages/LoginPage.tsx
> apps/admin/src/pages/Placeholder.tsx
> apps/admin/src/test/setup.ts
> apps/admin/src/vite-env.d.ts
> apps/admin/tsconfig.json
> apps/admin/vite.config.ts
> apps/admin/vitest.config.ts
> apps/cook/index.html
> apps/cook/package.json
> apps/cook/src/App.test.tsx
> ap … [+15327 chars]

### Assistant · 2026-12-17 06:26:27

Customer session keeps the access token in memory, and the refresh flow looks right. Next I'll grep the whole diff for storage APIs and token handling across all four apps, including the rider service worker.

- `Bash` Grep diff for storage, token and unsafe DOM APIs

> **tool result** 6360 /Users/coditas/.claude/projects/-Users-coditas-Documents-AI-Engineer-session-4-/e03e7b81-7647-4539-ab56-9fe5fd3e8f9f/tool-results/full.diff
> 101:+      .mockResolvedValueOnce(json({ accessToken: 'at', user: { scopes: ['ops'] } }));
> 331:+ * SEC-05: access token lives in memory only (never localStorage). Refresh token is the
> 388:+  if (token) headers.Authorization = `Bearer ${token}`;
> 410:+      const data = (await res.json()) as { accessToken: string; user?: unknown };
> 411:+      session.setToken(data.accessToken, data.user);
> 438:+    let id = localStorage.getItem(KEY);
> 441:+      localStor … [+2319 chars]

### Assistant · 2026-12-17 06:26:31

Token storage is clean: only the device id and cook locale go to localStorage. Next is the admin login flow, where the TOTP and scope logic sits.

- `Bash` Show admin login flow section of diff

> **tool result** +import { StrictMode } from 'react';
> +import { createRoot } from 'react-dom/client';
> +import { BrowserRouter } from 'react-router';
> +import { App } from './App';
> +
> +const root = document.getElementById('root');
> +if (!root) throw new Error('#root missing');
> +createRoot(root).render(
> +  <StrictMode>
> +    <BrowserRouter>
> +      <App />
> +    </BrowserRouter>
> +  </StrictMode>,
> +);
> diff --git a/apps/admin/src/pages/LoginPage.tsx b/apps/admin/src/pages/LoginPage.tsx
> new file mode 100644
> index 0000000..cee0416
> --- /dev/null
> +++ b/apps/admin/src/pages/LoginPage.tsx
> @@ -0,0 +1,96 @@
> +import { useRef, us … [+4485 chars]

### Assistant · 2026-12-17 06:26:36

Admin login looks sound, but the route guard might only check authentication and not admin scope. I'll check the guards and role checks next.

- `Bash` Grep diff for route guards, scopes and roles

> **tool result** 101:+      .mockResolvedValueOnce(json({ accessToken: 'at', user: { scopes: ['ops'] } }));
> 134:+import { RequireAuth } from './RequireAuth';
> 143:+          <RequireAuth>
> 145:+          </RequireAuth>
> 188:+const GROUPS: Array<{ label?: string; scope?: Scope; items: Item[] }> = [
> 190:+    scope: 'ops',
> 205:+    scope: 'finance',
> 227:+/** UI-only scope gating (ADMAPP-BR-2); the server enforces with 403. Unknown scopes → show all. */
> 229:+  const scopes = (user as { scopes?: string[] } | null)?.scopes;
> 230:+  return GROUPS.filter((g) => !g.scope || !scopes || scopes.includes(g.scope)).map((g) => ( … [+2507 chars]

### Assistant · 2026-12-17 06:26:40

Nav gating is UI-only, and the server enforces it, which is acceptable. Now the shared components. I'll read Dialog, Tabs, SyncBar and Money.

- `Bash` Print Dialog, SyncBar, Tabs, Money component sources from diff

> **tool result** === Dialog @ 4814
> @@ -0,0 +1,126 @@
> +import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
> +import { createPortal } from 'react-dom';
> +import { cx } from '../cx';
> +
> +const FOCUSABLE =
> +  'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';
> +
> +function focusables(root: HTMLElement): HTMLElement[] {
> +  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => !el.hasAttribute('inert … [+10515 chars]

### Assistant · 2026-12-17 06:26:51

Dialog, Tabs, SyncBar and Money are read. Next are money.ts, Icon, the focus styles and the touch-target CSS.

- `Bash` Print money, Icon, Stepper, Field sources from diff

> **tool result** === packages/ui/src/money.ts @ 6118
> @@ -0,0 +1,20 @@
> +/**
> + * Format integer paise as Indian rupees: 123450 → "₹1,234.50", 1234567800 → "₹1,23,45,678.00".
> + * Integer arithmetic only (ui-system.md P3). Throws on non-integer input so float money never renders.
> + */
> +export function formatINR(paise: number): string {
> +  if (!Number.isSafeInteger(paise)) {
> +    throw new RangeError(`formatINR expects integer paise, got ${String(paise)}`);
> +  }
> +  const negative = paise < 0;
> +  const abs = Math.abs(paise);
> +  const fraction = abs % 100;
> +  const rupees = (abs - fraction) / 100; // exact: abs - fra … [+8518 chars]

### Assistant · 2026-12-17 06:26:59

Money formatting checks out, including Indian grouping. The Stepper's disabled buttons can drop focus, which I'll note. Next I'll check the CSS focus rules, touch-target sizes and reduced motion.

- `Bash` Grep CSS diff for focus, target size, reduced-motion rules

> **tool result** 3205:+      focusable="false"
> 3239:+  min-height: 100vh;
> 3263:+/* A11Y-02: visible focus everywhere, 3px info ring + 2px offset */
> 3264:+:focus-visible {
> 3265:+  outline: 3px solid var(--dabba-info);
> 3266:+  outline-offset: 2px;
> 3268:+/* Programmatic focus targets (h1 on route change, main) don't need a ring on mouse use */
> 3269:+[tabindex='-1']:focus:not(:focus-visible) {
> 3270:+  outline: none;
> 3273:+.sr-only {
> 3295:+.skip:focus {
> 3299:+.money,
> 3302:+  font-variant-numeric: tabular-nums;
> 3305:+/* A11Y-07: respect reduced motion */
> 3306:+@media (prefers-reduced-motion: reduce) {
> 3342:+  min-he … [+1853 chars]

- `Bash` View button, chip, and target-size CSS rules

> **tool result** +  font: var(--dabba-label);
> +}
> +.big {
> +  font: var(--dabba-display);
> +}
> +.h2 {
> +  font: var(--dabba-h2);
> +}
> +
> +/* ===== Buttons ===== */
> +.btn {
> +  font: 600 16px/20px var(--dabba-font);
> +  min-height: 44px;
> +  min-width: 44px;
> +  padding: var(--dabba-s-3) var(--dabba-s-4);
> +  border-radius: var(--dabba-r-md);
> +  border: 1px solid transparent;
> +  cursor: pointer;
> +  display: inline-flex;
> +  align-items: center;
> +  justify-content: center;
> +  gap: var(--dabba-s-2);
> +  text-decoration: none;
> +}
> +.btn-p {
> +  background: var(--dabba-primary);
> +  color: #fff;
> +}
> +.btn-p:hover:not([disabled]) {
> +  … [+2227 chars]

- `Bash` Check pseudo-element hit areas and list review docs

> **tool result** 3221:+*::before,
> 3222:+*::after {
> 3308:+  *::before,
> 3309:+  *::after {
> 3754:+.vegmark::after {
> 3991:+.tbl .btn::after {
> design-security.md
> design-ui.md
>       82 docs/reviews/design-ui.md

- `Read` /Users/coditas/Documents/AI Engineer/session 4 /docs/reviews/design-ui.md

> **tool result** 1	# Design UI review: `design.html`
> 2	
> 3	Reviewer: independent UI review (not the author). Date: 2026-12-17.
> 4	Inputs: `design.html` (read from source; no browser was used), `docs/specs/ui-system.md`, `docs/specs/app-customer.md`, `app-cook.md`, `app-rider.md`, `app-admin.md`, `docs/requirements.md` §3, `open-questions.md` (Q2).
> 5	Contrast ratios below were computed with the WCAG 2.1 relative-luminance formula (python one-liner, because node is not installed).
> 6	
> 7	## Summary
> 8	The board is a strong start. Tokens match `ui-system.md` §3.1 exactly. Status chips always pair an icon with text. De … [+16280 chars]

- `Bash` Show table button hit area and skip link CSS

> **tool result** +  position: relative;
> +}
> +/* compact density: 36 visual / 44 hit area */
> +.tbl .btn::after {
> +  content: '';
> +  position: absolute;
> +  inset: -4px 0;
> +}
> +
> +/* ===== Empty / loading ===== */
> +.empty {
> +  display: flex;
> ---SIDE
> +  display: flex;
> +  align-items: center;
> +  gap: var(--dabba-s-2);
> +  padding: 0 var(--dabba-s-3);
> +  min-height: 44px; /* review fix: 44 px hit area */
> +  border-radius: var(--dabba-r-md);
> +  font-weight: 500;
> +}
> +.side a[aria-current='page'] {
> +  background: var(--dabba-primary);
> +  color: #fff;
> +}
> +/* review fix UI-10: info ring is 1.88:1 on side bg; white is 13.72:1 … [+207 chars]

### Assistant · 2026-12-17 06:27:16

The design-review fixes are about design.html, not the shipped CSS, so I'll keep them out of scope. Next I'll check the rider service worker for caching of authenticated responses, the eslint a11y config, and the OTP timer.

- `Bash` Show eslint config and rider service worker diffs

> **tool result** diff --git a/eslint.config.js b/eslint.config.js
> index e1df3fa..4dc0fa2 100644
> --- a/eslint.config.js
> +++ b/eslint.config.js
> @@ -1,6 +1,19 @@
>  import tseslint from 'typescript-eslint';
> +import jsxA11y from 'eslint-plugin-jsx-a11y';
> +import reactHooks from 'eslint-plugin-react-hooks';
> +
>  export default tseslint.config(
>    { ignores: ['**/dist/**', '**/node_modules/**', '**/coverage/**'] },
>    ...tseslint.configs.recommended,
>    { rules: { '@typescript-eslint/no-explicit-any': 'warn', '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }] } },
> +  // React apps + @dabba/ui: a … [+5144 chars]

### Assistant · 2026-12-17 06:27:20

ESLint covers the apps and packages with jsx-a11y and react-hooks, and the rider SW is a placeholder that caches nothing. Next are the OTP login component, the Page/route-focus behaviour, and the Vite proxy config.

- `Bash` Print OTP login, layout/Page, and vite config sources

> **tool result** === packages/ui/src/components/OtpLogin.tsx @ 5371
> @@ -0,0 +1,233 @@
> +import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
> +import { Button } from './Button';
> +import { Field } from './Field';
> +import { Page } from './Layout';
> +
> +export type AuthCardProps = { appName: string; title: string; children: ReactNode; simple?: boolean };
> +
> +/** Centered card used by login / verification screens (outside the AppShell). */
> +export function AuthCard({ appName, title, children, simple }: AuthCardProps) {
> +  return (
> +    <main id="main" className={simple ? 'auth-wrap simpl … [+8802 chars]

- `Bash` Show rest of OtpLogin form and Page focus logic

> **tool result** +      setBusy(false);
> +    }
> +  };
> +
> +  const masked = (() => {
> +    const n = normalisePhone(phone);
> +    return n ? `+91 ••••• ${n.slice(5)}` : phone;
> +  })();
> +
> +  if (step === 'phone') {
> +    return (
> +      <AuthCard appName={appName} title={m.phoneTitle} simple={simple}>
> +        <form className="col" onSubmit={submitPhone} noValidate>
> +          <Field
> +            label={m.phoneLabel}
> +            hint={m.phoneHint}
> +            error={error ?? undefined}
> +            type="tel"
> +            inputMode="numeric"
> +            autoComplete="tel-national"
> +            name="phone"
> +       … [+2658 chars]

### Assistant · 2026-12-17 06:27:31

Page focus and the OTP flow look fine. Now I'll grep for float money handling and hard-coded policy values across the apps and packages.

- `Bash` Grep diff for float money arithmetic and paise usage

> **tool result** 4365:+  it('renders ₹ from integer paise with tabular numerals class', () => {
> 4368:+        <Money paise={123450} />
> 4369:+        <Money paise={8500} signed />
> 4372:+    expect(screen.getByText('₹1,234.50')).toHaveClass('money');
> 4373:+    expect(screen.getByText('+₹85.00')).toBeInTheDocument();
> 4495:+        <Money paise={100} />
> 5360:+  /** Integer paise. Floats throw. */
> 5361:+  paise: number;
> 5367:+export function Money({ paise, signed, className }: MoneyProps) {
> 5368:+  const text = formatINR(paise);
> 5369:+  return <span className={cx('money', className)}>{signed && paise > 0 ? `+${text … [+982 chars]

### Assistant · 2026-12-17 06:27:37

Money formatting throws on non-integers, and nothing in the diff wraps it in an error boundary. Next I'll check env/config files for leaked secrets or hard-coded policy values.

- `Bash` Grep for env exposure, policy hard-coding, error boundaries

> **tool result** 434:+/** Stable per-install id sent at OTP verify (not a secret). */
> 1349:+/** Stable per-install id sent at OTP verify (not a secret). */
> 2068:+/** Stable per-install id sent at OTP verify (not a secret). */
> 2772:+/** Stable per-install id sent at OTP verify (not a secret). */
> 3000:+  const { url = '/sw.js', enabled = import.meta.env.PROD } = opts;
> 4159:+.deadline {
> 4167:+.deadline-open {
> 4171:+.deadline-soon {
> 4175:+.deadline-locked {
> 4447:+  it('shows warning state within 2h and locked after the deadline', () => {
> 4448:+    const deadline = '2026-12-15T16:30:00Z'; // Tue 22:00 IST
> 4450:+    … [+2443 chars]

- `Bash` Check lang attribute handling and cook i18n module

> **tool result** 8:+<html lang="en">
> 776:+<html lang="en">
> 867:+    expect(document.documentElement.lang).toBe('hi');
> 1201:+  document.documentElement.lang = locale;
> 1481:+document.documentElement.lang = getLocale();
> 1695:+<html lang="en">
> 2358:+<html lang="en">
> @@ -0,0 +1,69 @@
> +import { useSyncExternalStore } from 'react';
> +import { en, type MessageKey } from './en';
> +import { hi } from './hi';
> +
> +export type Locale = 'en' | 'hi';
> +export const LOCALES: Record<Locale, { label: string; table: Partial<Record<MessageKey, string>> }> = {
> +  en: { label: 'English', table: en },
> +  hi: { label: 'हिन्दी', table: hi … [+1405 chars]

### Assistant · 2026-12-17 06:28:05

Locale handling is fine. Remaining checks are token values against the spec, whether axe and contrast tests exist, and the Button `aria-busy` contract.

- `Bash` Check token values, axe/contrast tests, aria-busy usage

> **tool result** +  --dabba-bg: #fff9f2;
> +  --dabba-surface: #ffffff;
> +  --dabba-surface-alt: #fbefe0;
> +  --dabba-text: #2b1d14;
> +  --dabba-text-muted: #6b5545;
> +  --dabba-primary: #b4441b;
> +  --dabba-primary-strong: #93360f;
> +  --dabba-accent: #e9a23b;
> +  --dabba-success: #2e6b30;
> +  --dabba-success-bg: #e7f3e8;
> +  --dabba-success-chip: #205c25;
> +  --dabba-warning-text: #7a4e00;
> +  --dabba-warning-bg: #fff1d6;
> +  --dabba-danger: #b3261e;
> +  --dabba-danger-text: #8c1d18;
> +  --dabba-danger-bg: #fdecea;
> +  --dabba-info: #1e5a8a;
> +  --dabba-info-text: #1b4f78;
> +  --dabba-info-bg: #e6f0f8;
> +  --dabba-conflict-text … [+2692 chars]

### Assistant · 2026-12-17 06:28:15

Tokens match the spec and the contrast and axe tests exist. One thing needs checking: `refreshSession()` clears the session on any network error, which could log riders out when they open the app offline. I'll check the rider guard and what app-rider.md requires.

- `Bash` Check rider offline/session requirements and rider RequireAuth

> **tool result** 4:App: `apps/rider` (installable PWA, service worker + IndexedDB, `simple` density — `ui-system.md`). Offline design per ADR-08.
> 12:| RIDAPP-FR-1 | OTP login; profile; availability toggle for tomorrow / today | RID-01 |
> 14:| RIDAPP-FR-3 | Route and all data needed to finish it cached in IndexedDB; app shell cached by service worker; app opens and works fully offline | RID-06 |
> 34:| RIDAPP-BR-6 | OTP cannot be verified offline (no OTP or hash cached — brute-force risk). Offline OTP delivery shows Pending "OTP will be checked when online"; mismatch at sync → Failed with "OTP didn't match — call  … [+4011 chars]

### Assistant · 2026-12-17 06:28:27

Confirmed: app-rider.md requires the app to open and work offline (RIDAPP-FR-3, plus the reload and offline edge cases). I'll pull exact line numbers for the High finding at the T-004 commit.

- `Bash` Get line numbers for refresh error handling in rider api

> **tool result** 50:  } catch {
> 76:  refreshing ??= (async () => {
> 79:      if (!res.ok) {
> 80:        session.clear();
> 86:    } catch {
> 87:      session.clear();
> 102:  if (!res.ok) throw await parseError(res);
> 117:  } catch {
> 149:      session.clear();
> 4:import { refreshSession } from './lib/api';
> 12:    if (s.status === 'unknown') void refreshSession();
> 15:  if (s.status === 'anonymous') return <Navigate to="/login" replace state={{ from: location.pathname }} />;
> 3
> 3
> 3

### Assistant · 2026-12-17 06:28:34

🔴 bug: rider app logs the user out on any network error, not just a rejected session. `refreshSession()` clears the session on a thrown fetch, and `RequireAuth` then redirects to `/login`. A rider who opens the app or reloads it offline lands on login, which breaks RIDAPP-FR-3 ("opens and works fully offline") and the reload and offline-stretch edge cases in `docs/specs/app-rider.md`. Fix: clear only on a 401/403 response, and keep the session unknown or show an offline state on network failure. `/Users/coditas/Documents/AI Engineer/session 4 /apps/rider/src/lib/api.ts:86`, `/Users/coditas/Documents/AI Engineer/session 4 /apps/rider/src/RequireAuth.tsx:15`. The same catch is in the customer, cook and admin copies of `lib/api.ts`.

Critical: none.

totals: 1🔴

Not run: `pnpm test` and `pnpm lint`, since Bash is limited to git here. The contrast and axe tests exist but are unverified.

I did not write `docs/reviews/critique-T-004.md`. My instructions say not to create report files and to return findings in the reply. The lower-severity findings are also withheld per your Critical/High-only request. They are: the SyncBar `retrying` countdown updating a polite live region each second, Dialog not making background content inert, Stepper losing focus when a button disables at min or max, `Money` throwing with no error boundary, `RequireAuth` dropping the query string from the return path, and admin nav failing open when `scopes` is missing. Say if you want them listed or written to a file.
