import { cx } from '../cx';
import { formatDayTime, formatRelative } from '../datetime';
import { Icon } from '../Icon';

export type DeadlineNoteProps = {
  /** Server-provided deadline (ISO string or Date). The UI never computes cut-offs (P5). */
  deadlineAt: string | Date;
  /** Injected clock for tests / server time sync. */
  now?: Date;
  label?: string;
  lockedLabel?: string;
  /** Show warning style when the deadline is closer than this (display only). */
  warnWithinMs?: number;
  className?: string;
};

/** "Change by Tue 22:00 · in 3h"; warning style < 2h; locked after the deadline. */
export function DeadlineNote({
  deadlineAt,
  now = new Date(),
  label = 'Change by',
  lockedLabel = 'Locked since',
  warnWithinMs = 2 * 60 * 60 * 1000,
  className,
}: DeadlineNoteProps) {
  const at = typeof deadlineAt === 'string' ? new Date(deadlineAt) : deadlineAt;
  const diff = at.getTime() - now.getTime();
  const state = diff <= 0 ? 'locked' : diff < warnWithinMs ? 'soon' : 'open';
  const when = formatDayTime(at);
  const rel = formatRelative(at, now);
  return (
    <span className={cx('deadline', `deadline-${state}`, className)}>
      <Icon name={state === 'locked' ? 'lock' : 'clock'} />
      <span>
        {state === 'locked' ? lockedLabel : label} <time dateTime={at.toISOString()}>{when}</time>
        {state !== 'locked' && rel ? ` · ${rel}` : ''}
      </span>
    </span>
  );
}
