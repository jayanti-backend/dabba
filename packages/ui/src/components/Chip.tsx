import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../cx';
import { Icon, type IconName } from '../Icon';

export type Tone = 'success' | 'warning' | 'danger' | 'info' | 'conflict' | 'accent' | 'neutral' | 'outline';

const TONE: Record<Tone, string> = {
  success: 'c-ok',
  warning: 'c-warn',
  danger: 'c-bad',
  info: 'c-info',
  conflict: 'c-conf',
  accent: 'c-acc',
  neutral: 'c-neu',
  outline: 'c-out',
};

export type ChipProps = HTMLAttributes<HTMLSpanElement> & { tone?: Tone; icon?: IconName; children: ReactNode };

/** Status/diet chip: always icon (optional) + text; never colour alone (A11Y-03). */
export function Chip({ tone = 'neutral', icon, className, children, ...rest }: ChipProps) {
  return (
    <span className={cx('chip', TONE[tone], className)} {...rest}>
      {icon ? <Icon name={icon} /> : null}
      {children}
    </span>
  );
}

/** Pill badge for counts / short highlights (turmeric accent, dark text only). */
export function Badge({ tone = 'accent', className, children, ...rest }: ChipProps) {
  return (
    <span className={cx('chip', TONE[tone], 'num', className)} {...rest}>
      {children}
    </span>
  );
}

export type OrderStatus =
  | 'scheduled'
  | 'confirmed'
  | 'preparing'
  | 'ready'
  | 'picked_up'
  | 'delivered'
  | 'skipped'
  | 'reallocating'
  | 'unfulfilled'
  | 'delivery_failed'
  | 'cancelled';

const STATUS: Record<OrderStatus, { label: string; tone: Tone; icon: IconName }> = {
  scheduled: { label: 'Scheduled', tone: 'neutral', icon: 'calendar' },
  confirmed: { label: 'Confirmed', tone: 'info', icon: 'check' },
  preparing: { label: 'Cooking', tone: 'warning', icon: 'utensils' },
  ready: { label: 'Ready', tone: 'info', icon: 'box' },
  picked_up: { label: 'On the way', tone: 'info', icon: 'bike' },
  delivered: { label: 'Delivered', tone: 'success', icon: 'check' },
  skipped: { label: 'Skipped', tone: 'neutral', icon: 'minus' },
  reallocating: { label: 'Finding a cook', tone: 'warning', icon: 'refresh' },
  unfulfilled: { label: 'Not delivered', tone: 'danger', icon: 'error' },
  delivery_failed: { label: 'Delivery failed', tone: 'danger', icon: 'error' },
  cancelled: { label: 'Cancelled', tone: 'outline', icon: 'x' },
};

export function StatusChip({ status, label }: { status: OrderStatus; label?: string }) {
  const s = STATUS[status];
  return (
    <Chip tone={s.tone} icon={s.icon}>
      {label ?? s.label}
    </Chip>
  );
}

export type Diet = 'veg' | 'jain' | 'nonveg';
const DIET: Record<Diet, string> = { veg: 'Veg', jain: 'Jain', nonveg: 'Non-veg' };

export function DietTag({ diet, label }: { diet: Diet; label?: string }) {
  return (
    <span className={cx('chip', diet === 'nonveg' ? 'c-out' : 'c-ok')}>
      {diet !== 'nonveg' ? <span className="vegmark" aria-hidden="true" /> : null}
      {label ?? DIET[diet]}
    </span>
  );
}

export function AllergenChip({ children }: { children: ReactNode }) {
  return (
    <Chip tone="danger" icon="alert">
      {children}
    </Chip>
  );
}

export type SyncStatus = 'pending' | 'synced' | 'conflict' | 'failed';
const SYNC: Record<SyncStatus, { label: string; tone: Tone; icon: IconName }> = {
  pending: { label: 'Pending', tone: 'warning', icon: 'clock' },
  synced: { label: 'Synced', tone: 'success', icon: 'check' },
  conflict: { label: 'Conflict', tone: 'conflict', icon: 'split' },
  failed: { label: 'Failed', tone: 'danger', icon: 'error' },
};

export function SyncBadge({ status, label }: { status: SyncStatus; label?: string }) {
  const s = SYNC[status];
  return (
    <Chip tone={s.tone} icon={s.icon}>
      {label ?? s.label}
    </Chip>
  );
}
