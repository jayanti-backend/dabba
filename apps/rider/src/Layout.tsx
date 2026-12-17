import { Outlet, useLocation } from 'react-router';
import { AppHeader, AppShell, BottomNav, SyncBar, type NavItem } from '@dabba/ui';
import { useOnline } from './hooks/useOnline';
import { useSession } from './lib/session';
import { RouterLink } from './RouterLink';
import { APP_NAME } from './config';

const NAV: Omit<NavItem, 'current'>[] = [
  { href: '/', label: 'Route', icon: 'list' },
  { href: '/sync', label: 'Sync', icon: 'refresh' },
  { href: '/containers', label: 'Boxes', icon: 'box' },
  { href: '/profile', label: 'Me', icon: 'user' },
];

const isCurrent = (pathname: string, href: string) =>
  href === '/' ? pathname === '/' || pathname.startsWith('/pickup') || pathname.startsWith('/drop') : pathname.startsWith(href);

/** Simple density. SyncBar is wired to real outbox state in T-403; for now it reflects connectivity. */
export function Layout() {
  const { pathname } = useLocation();
  const online = useOnline();
  const s = useSession();
  // Offline = no connectivity, or the session refresh couldn't reach the server (cached profile mode).
  const offline = !online || s.status === 'offline';
  const riderName =
    s.status === 'offline' ? s.profile?.name : (s.status === 'authenticated' ? (s.user as { name?: unknown } | null)?.name : undefined);
  return (
    <AppShell
      density="simple"
      header={<AppHeader title={APP_NAME} subtitle={typeof riderName === 'string' ? riderName : undefined} />}
      topBar={offline ? <SyncBar state={{ kind: 'offline', pending: 0 }} /> : null}
      nav={
        <BottomNav
          label="Rider app"
          linkComponent={RouterLink}
          items={NAV.map((n) => ({ ...n, current: isCurrent(pathname, n.href) }))}
        />
      }
    >
      <Outlet />
    </AppShell>
  );
}
