import type { ReactNode } from 'react';
import { cx } from '../cx';
import { Icon, type IconName } from '../Icon';

export type BannerTone = 'info' | 'warning' | 'error' | 'success' | 'conflict';

const MAP: Record<BannerTone, { cls: string; icon: IconName }> = {
  info: { cls: 'b-info', icon: 'info' },
  warning: { cls: 'b-warn', icon: 'alert' },
  error: { cls: 'b-bad', icon: 'error' },
  success: { cls: 'b-ok', icon: 'check' },
  conflict: { cls: 'b-conf', icon: 'split' },
};

export type BannerProps = {
  tone?: BannerTone;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
};

/** Errors use role="alert" (assertive); other tones role="status" (polite). */
export function Banner({ tone = 'info', title, children, action, className }: BannerProps) {
  const m = MAP[tone];
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cx('banner', m.cls, className)}>
      <Icon name={m.icon} />
      <div className="banner-body">
        {title ? <strong>{title}</strong> : null}
        {children ? <div>{children}</div> : null}
      </div>
      {action}
    </div>
  );
}
