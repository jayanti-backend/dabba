import {
  useEffect,
  useRef,
  type AnchorHTMLAttributes,
  type ComponentType,
  type ReactNode,
} from 'react';
import { cx } from '../cx';
import { Icon, type IconName } from '../Icon';
import { IconButton } from './Button';

/** Router-agnostic link: apps pass an adapter around their router's <Link>. */
export type LinkComponent = ComponentType<
  AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode }
>;
const DefaultLink: LinkComponent = ({ children, ...p }) => <a {...p}>{children}</a>;

export type NavItem = { href: string; label: string; icon: IconName; current?: boolean };

export type AppHeaderProps = {
  /** App / brand name shown in the bar (screen title is the <h1> in <Page>). */
  title: ReactNode;
  subtitle?: ReactNode;
  onBack?: () => void;
  backLabel?: string;
  actions?: ReactNode;
  logo?: boolean;
};

export function AppHeader({ title, subtitle, onBack, backLabel = 'Back', actions, logo = true }: AppHeaderProps) {
  return (
    <header className="apphdr">
      {onBack ? <IconButton className="back" icon="back" label={backLabel} onClick={onBack} /> : null}
      <div className="apphdr-title">
        {logo && !onBack ? (
          <span className="logo" aria-hidden="true">
            D
          </span>
        ) : null}
        <span>{title}</span>
        {subtitle ? <span className="apphdr-sub">{subtitle}</span> : null}
      </div>
      {actions}
    </header>
  );
}

export type BottomNavProps = { items: NavItem[]; label?: string; linkComponent?: LinkComponent };

/** Mobile bottom navigation: max 5 items, icon + label, aria-current on the active item. */
export function BottomNav({ items, label = 'Main', linkComponent: L = DefaultLink }: BottomNavProps) {
  return (
    <nav className="bnav" aria-label={label}>
      <ul>
        {items.map((it) => (
          <li key={it.href}>
            <L href={it.href} aria-current={it.current ? 'page' : undefined}>
              <Icon name={it.icon} />
              {it.label}
            </L>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export type SideNavGroup = { label?: string; items: NavItem[] };
export type SideNavProps = {
  brand: ReactNode;
  groups: SideNavGroup[];
  label?: string;
  linkComponent?: LinkComponent;
  footer?: ReactNode;
};

/** Admin sidebar (desktop ≥ 1024 px). */
export function SideNav({ brand, groups, label = 'Main', linkComponent: L = DefaultLink, footer }: SideNavProps) {
  return (
    <nav className="side" aria-label={label}>
      <div className="brand">
        <span className="logo" aria-hidden="true">
          D
        </span>
        {brand}
      </div>
      {groups.map((g, gi) => (
        <div key={g.label ?? gi}>
          {g.label ? <div className="grp">{g.label}</div> : null}
          <ul>
            {g.items.map((it) => (
              <li key={it.href}>
                <L href={it.href} aria-current={it.current ? 'page' : undefined}>
                  <Icon name={it.icon} />
                  {it.label}
                </L>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {footer}
    </nav>
  );
}

export type AppShellProps = {
  density?: 'standard' | 'simple';
  layout?: 'mobile' | 'desktop';
  header?: ReactNode;
  /** Bottom nav (mobile) */
  nav?: ReactNode;
  /** Side nav (desktop) */
  sidebar?: ReactNode;
  /** Persistent bar under the header (e.g. rider SyncBar). */
  topBar?: ReactNode;
  skipLabel?: string;
  children: ReactNode;
};

/** Landmarks + skip link (A11Y-06). */
export function AppShell({
  density = 'standard',
  layout = 'mobile',
  header,
  nav,
  sidebar,
  topBar,
  skipLabel = 'Skip to content',
  children,
}: AppShellProps) {
  const skip = (
    <a className="skip" href="#main">
      {skipLabel}
    </a>
  );
  if (layout === 'desktop') {
    return (
      <div className={cx('shell-desktop', density === 'simple' && 'simple')}>
        {skip}
        {sidebar}
        <div className="dmain">
          {header}
          {topBar}
          <main id="main" className="shell-main" tabIndex={-1}>
            {children}
          </main>
        </div>
      </div>
    );
  }
  return (
    <div className={cx('shell', density === 'simple' && 'simple')}>
      {skip}
      {header}
      {topBar}
      <main id="main" className="shell-main" tabIndex={-1}>
        {children}
      </main>
      {nav}
    </div>
  );
}

export type PageProps = {
  title: string;
  /** Appended to document.title: "<title> · <titleSuffix>". */
  titleSuffix?: string;
  actions?: ReactNode;
  children?: ReactNode;
  /** Move focus to the h1 on mount (route change). Default true. */
  focusOnMount?: boolean;
};

/** One h1 per screen; sets document.title and moves focus to the h1 on route change (A11Y-06). */
export function Page({ title, titleSuffix = 'Dabba', actions, children, focusOnMount = true }: PageProps) {
  const h1 = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    document.title = titleSuffix ? `${title} · ${titleSuffix}` : title;
    if (focusOnMount) h1.current?.focus({ preventScroll: false });
  }, [title, titleSuffix, focusOnMount]);
  return (
    <>
      <div className="page-head">
        <h1 ref={h1} tabIndex={-1}>
          {title}
        </h1>
        {actions}
      </div>
      {children}
    </>
  );
}
