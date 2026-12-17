import { useId, useLayoutEffect, useRef } from 'react';
import { Icon } from '../Icon';

export type StepperProps = {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  hint?: string;
  disabled?: boolean;
};

/** Integer +/- control for counts (capacity, containers, seats). Buttons are 56px targets. */
export function Stepper({ label, value, onChange, min = 0, max = Number.MAX_SAFE_INTEGER, step = 1, hint, disabled }: StepperProps) {
  const id = useId();
  const labelId = `${id}-label`;
  const hintId = hint ? `${id}-hint` : undefined;
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const decRef = useRef<HTMLButtonElement>(null);
  const incRef = useRef<HTMLButtonElement>(null);
  const pressed = useRef<HTMLButtonElement | null>(null);
  // A focused button that becomes disabled (hit min/max) drops focus to <body>. Hand focus to the
  // other button instead so keyboard / switch users keep their place.
  useLayoutEffect(() => {
    const btn = pressed.current;
    pressed.current = null;
    if (!btn?.disabled) return;
    const other = btn === decRef.current ? incRef.current : decRef.current;
    const active = document.activeElement;
    if (other && !other.disabled && (active === btn || active === document.body || active === null)) other.focus();
  }, [value]);
  return (
    <div className="stepper-wrap">
      <span id={labelId} className="lbl">
        {label}
      </span>
      <div className="stepper" role="group" aria-labelledby={labelId} aria-describedby={hintId}>
        <button
          type="button"
          ref={decRef}
          aria-label={`Decrease ${label}`}
          disabled={disabled || value <= min}
          onClick={(e) => {
            pressed.current = e.currentTarget;
            onChange(clamp(value - step));
          }}
        >
          <Icon name="minus" />
        </button>
        <output aria-live="polite" aria-labelledby={labelId}>
          {value}
        </output>
        <button
          type="button"
          ref={incRef}
          aria-label={`Increase ${label}`}
          disabled={disabled || value >= max}
          onClick={(e) => {
            pressed.current = e.currentTarget;
            onChange(clamp(value + step));
          }}
        >
          <Icon name="plus" />
        </button>
      </div>
      {hint ? (
        <span id={hintId} className="hint">
          {hint}
        </span>
      ) : null}
    </div>
  );
}
