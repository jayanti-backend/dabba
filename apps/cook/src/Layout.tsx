import { Outlet, useLocation } from 'react-router';
import { AppHeader, AppShell, BottomNav, Icon, type NavItem } from '@dabba/ui';
import { RouterLink } from './RouterLink';
import { t, useLocale, type MessageKey } from './i18n';

const NAV: Array<{ href: string; key: MessageKey; icon: NavItem['icon'] }> = [
  { href: '/', key: 'nav.today', icon: 'home' },
  { href: '/menu', key: 'nav.menu', icon: 'utensils' },
  { href: '/capacity', key: 'nav.capacity', icon: 'calendar' },
  { href: '/earnings', key: 'nav.earnings', icon: 'wallet' },
  { href: '/more', key: 'nav.more', icon: 'more' },
];

const isCurrent = (pathname: string, href: string) =>
  href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);

/** Simple density (56px targets, 18px body) — app-cook.md §5. */
export function Layout() {
  useLocale(); // re-render on language change
  const { pathname } = useLocation();
  return (
    <AppShell
      density="simple"
      header={
        <AppHeader
          title={t('app.name')}
          actions={
            <RouterLink href="/inbox" className="btn btn-g btn-icon btn-lg" aria-label={t('header.inbox')}>
              <Icon name="bell" />
            </RouterLink>
          }
        />
      }
      nav={
        <BottomNav
          label={t('nav.label')}
          linkComponent={RouterLink}
          items={NAV.map((n) => ({ href: n.href, label: t(n.key), icon: n.icon, current: isCurrent(pathname, n.href) }))}
        />
      }
    >
      <Outlet />
    </AppShell>
  );
}
