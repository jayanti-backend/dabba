import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { cx } from '../cx';

const FOCUSABLE =
  'a[href], area[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';

function focusables(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => !el.hasAttribute('inert'));
}

export type DialogProps = {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  /** Plain-text consequence / description, linked via aria-describedby. */
  description?: ReactNode;
  children?: ReactNode;
  /** Action buttons row. */
  actions?: ReactNode;
  /** 'sheet' = bottom sheet (mobile), 'dialog' = centred modal. */
  variant?: 'dialog' | 'sheet';
  /** Element to focus on open; defaults to the first focusable element. */
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** Close when clicking the scrim (default true). */
  dismissOnBackdrop?: boolean;
  /** Use alertdialog role for confirmations of destructive actions. */
  role?: 'dialog' | 'alertdialog';
};

/** Modal dialog / bottom sheet: focus trap, Esc closes, focus returns to the opener. */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  actions,
  variant = 'dialog',
  initialFocusRef,
  dismissOnBackdrop = true,
  role = 'dialog',
}: DialogProps) {
  const id = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = panelRef.current;
    // Make everything outside the modal inert (not focusable, hidden from AT). Only siblings we
    // changed are restored, so app-owned `inert` and stacked dialogs keep working.
    const overlay = overlayRef.current;
    const inerted: Element[] = [];
    if (overlay) {
      for (const el of Array.from(document.body.children)) {
        if (el === overlay || el.contains(overlay) || el.hasAttribute('inert')) continue;
        if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE' || el.tagName === 'TEMPLATE') continue;
        el.setAttribute('inert', '');
        inerted.push(el);
      }
    }
    const target = initialFocusRef?.current ?? (panel ? focusables(panel)[0] : undefined) ?? panel;
    target?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
      // Restore before refocusing: inert elements can't take focus.
      for (const el of inerted) el.removeAttribute('inert');
      opener?.focus();
    };
    // Run only on open/close; initialFocusRef is read once at open time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onCloseRef.current();
      return;
    }
    if (e.key !== 'Tab' || !panelRef.current) return;
    const items = focusables(panelRef.current);
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) {
      e.preventDefault();
      panelRef.current.focus();
      return;
    }
    const active = document.activeElement;
    if (e.shiftKey && (active === first || active === panelRef.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const titleId = `${id}-title`;
  const descId = description ? `${id}-desc` : undefined;

  return createPortal(
    <div
      ref={overlayRef}
      role="presentation"
      className={cx('overlay', variant === 'sheet' && 'overlay-sheet')}
      onMouseDown={(e) => {
        if (dismissOnBackdrop && e.target === e.currentTarget) onCloseRef.current();
      }}
    >
      <div
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        tabIndex={-1}
        className={variant === 'sheet' ? 'sheet' : 'dialog'}
        onKeyDown={onKeyDown}
      >
        {variant === 'sheet' ? <div className="grab" aria-hidden="true" /> : null}
        <h2 id={titleId}>{title}</h2>
        {description ? <p id={descId}>{description}</p> : null}
        {children}
        {actions ? <div className="dialog-actions">{actions}</div> : null}
      </div>
    </div>,
    document.body,
  );
}

export function Sheet(props: Omit<DialogProps, 'variant'>) {
  return <Dialog {...props} variant="sheet" />;
}
