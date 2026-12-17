import { Outlet, useLocation } from 'react-router';
import { AppShell, Banner, IconButton, SideNav, type IconName, type SideNavGroup } from '@dabba/ui';
import { auth } from './lib/api';
import { useSession } from './lib/session';
import { RouterLink } from './RouterLink';

type Scope = 'ops' | 'finance';
type Item = { href: string; label: string; icon: IconName };
const GROUPS: Array<{ label?: string; scope?: Scope; items: Item[] }> = [
  {
    scope: 'ops',
    items: [
      { href: '/', label: 'Dashboard', icon: 'chart' },
      { href: '/exceptions', label: 'Exceptions', icon: 'alert' },
      { href: '/reallocations', label: 'Reallocations', icon: 'refresh' },
      { href: '/cooks', label: 'Cooks', icon: 'utensils' },
      { href: '/customers', label: 'Customers', icon: 'user' },
      { href: '/riders', label: 'Riders', icon: 'bike' },
      { href: '/routes', label: 'Routes', icon: 'list' },
      { href: '/complaints', label: 'Complaints', icon: 'info' },
      { href: '/containers', label: 'Containers', icon: 'box' },
    ],
  },
  {
    label: 'Finance',
    scope: 'finance',
    items: [
      { href: '/finance/ledger', label: 'Ledger', icon: 'wallet' },
      { href: '/finance/payouts', label: 'Payouts', icon: 'wallet' },
      { href: '/finance/refunds', label: 'Refunds', icon: 'wallet' },
      { href: '/finance/reconciliation', label: 'Reconciliation', icon: 'check' },
      { href: '/finance/reports', label: 'Reports', icon: 'chart' },
    ],
  },
  {
    label: 'System',
    items: [
      { href: '/policies', label: 'Policies', icon: 'settings' },
      { href: '/audit', label: 'Audit log', icon: 'shield' },
      { href: '/jobs', label: 'Jobs', icon: 'clock' },
    ],
  },
];

const isCurrent = (pathname: string, href: string) =>
  href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);

/**
 * UI-only scope gating (ADMAPP-BR-2); the server enforces with 403.
 * Fails closed: missing/malformed scopes → scoped groups (finance, ops) are hidden.
 */
function visibleGroups(user: unknown, pathname: string): SideNavGroup[] {
  const raw = (user as { scopes?: unknown } | null)?.scopes;
  const scopes = Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
  return GROUPS.filter((g) => !g.scope || scopes.includes(g.scope)).map((g) => ({
    label: g.label,
    items: g.items.map((i) => ({ ...i, current: isCurrent(pathname, i.href) })),
  }));
}

/** Desktop layout with sidebar (≥ 1024 px). */
export function Layout() {
  const { pathname } = useLocation();
  const s = useSession();
  const user = s.status === 'authenticated' ? s.user : null;
  return (
    <AppShell
      layout="desktop"
      sidebar={
        <SideNav
          brand="Dabba Ops"
          label="Admin"
          linkComponent={RouterLink}
          groups={visibleGroups(user, pathname)}
        />
      }
      header={
        <header className="dtop">
          <span className="lbl muted grow">
            All times Asia/Kolkata
          </span>
          <IconButton icon="logout" label="Log out" onClick={() => void auth.logout()} />
        </header>
      }
    >
      <div className="small-screen-note">
        <Banner tone="info">Use a larger screen for ops actions.</Banner>
      </div>
      <Outlet />
    </AppShell>
  );
}
