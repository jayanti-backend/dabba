import { Outlet, useLocation } from 'react-router';
import { AppHeader, AppShell, BottomNav, Icon, type NavItem } from '@dabba/ui';
import { RouterLink } from './RouterLink';
import { APP_NAME } from './config';

const NAV: Omit<NavItem, 'current'>[] = [
  { href: '/', label: 'Home', icon: 'home' },
  { href: '/calendar', label: 'Calendar', icon: 'calendar' },
  { href: '/discover', label: 'Discover', icon: 'search' },
  { href: '/wallet', label: 'Wallet', icon: 'wallet' },
  { href: '/profile', label: 'Profile', icon: 'user' },
];

export function isCurrent(pathname: string, href: string): boolean {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);
}

export function Layout() {
  const { pathname } = useLocation();
  return (
    <AppShell
      header={
        <AppHeader
          title={APP_NAME}
          actions={
            <RouterLink href="/inbox" className="btn btn-g btn-icon" aria-label="Notifications">
              <Icon name="bell" />
            </RouterLink>
          }
        />
      }
      nav={
        <BottomNav
          label="Customer app"
          linkComponent={RouterLink}
          items={NAV.map((n) => ({ ...n, current: isCurrent(pathname, n.href) }))}
        />
      }
    >
      <Outlet />
    </AppShell>
  );
}

