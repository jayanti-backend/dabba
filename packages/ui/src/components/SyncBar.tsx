import { useEffect, useRef, useState } from 'react';
import { cx } from '../cx';
import { Icon, type IconName } from '../Icon';

export type SyncBarState =
  | { kind: 'offline'; pending: number }
  | { kind: 'sending'; count: number }
  | { kind: 'synced'; at: string }
  | { kind: 'retrying'; inSeconds: number }
  | { kind: 'attention'; count: number };

export type SyncBarMessages = {
  offline: (n: number) => string;
  sending: (n: number) => string;
  synced: (at: string) => string;
  retrying: (s: number) => string;
  attention: (n: number) => string;
  sendNow: string;
  review: string;
};

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export const defaultSyncBarMessages: SyncBarMessages = {
  offline: (n) =>
    n === 0 ? 'Offline — nothing waiting' : `${n} ${plural(n, 'action', 'actions')} waiting — will send when online`,
  sending: (n) => `Sending ${n}…`,
  synced: (at) => `All synced · ${at}`,
  retrying: (s) => `Retrying in ${s}s`,
  attention: (n) => `${n} need${n === 1 ? 's' : ''} attention`,
  sendNow: 'Send now',
  review: 'Review',
};

const LOOK: Record<SyncBarState['kind'], { cls: string; icon: IconName }> = {
  offline: { cls: 'b-warn', icon: 'cloudOff' },
  sending: { cls: 'b-info', icon: 'refresh' },
  synced: { cls: 'b-ok', icon: 'check' },
  retrying: { cls: 'b-warn', icon: 'clock' },
  attention: { cls: 'b-bad', icon: 'error' },
};

function textFor(state: SyncBarState, m: SyncBarMessages): string {
  switch (state.kind) {
    case 'offline':
      return m.offline(state.pending);
    case 'sending':
      return m.sending(state.count);
    case 'synced':
      return m.synced(state.at);
    case 'retrying':
      return m.retrying(state.inSeconds);
    case 'attention':
      return m.attention(state.count);
  }
}

export type SyncBarProps = {
  state: SyncBarState;
  onSendNow?: () => void;
  onReview?: () => void;
  messages?: Partial<SyncBarMessages>;
  className?: string;
};

/**
 * Global rider sync status (RID-06, RIDAPP-AC-10).
 * Routine changes are announced politely via role="status"; a *new* conflict/failure count is
 * announced once through an assertive region.
 */
export function SyncBar({ state, onSendNow, onReview, messages, className }: SyncBarProps) {
  const m = { ...defaultSyncBarMessages, ...messages };
  const text = textFor(state, m);
  const look = LOOK[state.kind];
  const attentionCount = state.kind === 'attention' ? state.count : 0;
  const announced = useRef(0);
  const [alertText, setAlertText] = useState('');

  useEffect(() => {
    if (attentionCount > announced.current) {
      setAlertText(text);
    }
    announced.current = attentionCount;
  }, [attentionCount, text]);

  const showSendNow = onSendNow && (state.kind === 'offline' || state.kind === 'retrying');
  return (
    <div className={cx('syncbar', look.cls, className)}>
      <Icon name={look.icon} />
      <span className="syncbar-text" role="status" aria-live="polite" aria-atomic="true">
        {text}
      </span>
      <span className="sr-only" role="alert" aria-live="assertive" aria-atomic="true">
        {state.kind === 'attention' ? alertText : ''}
      </span>
      {showSendNow ? (
        <button type="button" className="btn btn-s" onClick={onSendNow}>
          {m.sendNow}
        </button>
      ) : null}
      {state.kind === 'attention' && onReview ? (
        <button type="button" className="btn btn-s" onClick={onReview}>
          {m.review}
        </button>
      ) : null}
    </div>
  );
}
