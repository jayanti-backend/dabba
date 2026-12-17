import type { ReactNode } from 'react';
import { Icon, type IconName } from '../Icon';
import { Banner } from './Banner';
import { Button } from './Button';

export type EmptyStateProps = {
  title: ReactNode;
  children?: ReactNode;
  icon?: IconName;
  action?: ReactNode;
  /** Heading level (default h2; page h1 lives in <Page>). */
  headingAs?: 'h2' | 'h3';
};

export function EmptyState({ title, children, icon = 'box', action, headingAs = 'h2' }: EmptyStateProps) {
  const H = headingAs;
  return (
    <div className="empty">
      <div className="ic">
        <Icon name={icon} />
      </div>
      <H>{title}</H>
      {children ? <p className="muted">{children}</p> : null}
      {action}
    </div>
  );
}

/** Placeholder lines while loading. Announces a single "Loading" to screen readers. */
export function Skeleton({ lines = 3, label = 'Loading' }: { lines?: number; label?: string }) {
  return (
    <div className="sk" aria-busy="true">
      <span className="sr-only">{label}</span>
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="sk-line" aria-hidden="true" style={{ width: `${100 - ((i * 17) % 45)}%` }} />
      ))}
    </div>
  );
}

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="spin-wrap" role="status">
      <span className="spin" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </div>
  );
}

/** Error with Retry (every data screen uses Empty + Skeleton + Error). */
export function ErrorState({ title = "Couldn't load this", children, onRetry, retryLabel = 'Try again' }: {
  title?: ReactNode;
  children?: ReactNode;
  onRetry?: () => void;
  retryLabel?: string;
}) {
  return (
    <Banner
      tone="error"
      title={title}
      action={
        onRetry ? (
          <Button variant="secondary" onClick={onRetry}>
            {retryLabel}
          </Button>
        ) : undefined
      }
    >
      {children}
    </Banner>
  );
}
