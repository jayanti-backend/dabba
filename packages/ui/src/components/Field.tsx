import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';
import { cx } from '../cx';
import { Icon } from '../Icon';

type Described = { label: ReactNode; hint?: ReactNode; error?: ReactNode };

function useDescribedBy(id: string | undefined, hint: ReactNode, error: ReactNode, extra?: string) {
  const auto = useId();
  const inputId = id ?? `f${auto}`;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-err` : undefined;
  const describedBy = [extra, hintId, errorId].filter(Boolean).join(' ') || undefined;
  return { inputId, hintId, errorId, describedBy };
}

function FieldMeta({ hint, hintId, error, errorId }: { hint: ReactNode; hintId?: string; error: ReactNode; errorId?: string }) {
  return (
    <>
      {hint ? (
        <span id={hintId} className="hint">
          {hint}
        </span>
      ) : null}
      {error ? (
        <span id={errorId} className="err">
          <Icon name="error" />
          {error}
        </span>
      ) : null}
    </>
  );
}

export type FieldProps = Described & InputHTMLAttributes<HTMLInputElement>;

/** Text input with visible label, hint and error linked via aria-describedby (A11Y-05). */
export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field(
  { label, hint, error, id, className, 'aria-describedby': extra, ...rest },
  ref,
) {
  const { inputId, hintId, errorId, describedBy } = useDescribedBy(id, hint, error, extra);
  return (
    <div className="field">
      <label htmlFor={inputId}>{label}</label>
      <input
        ref={ref}
        id={inputId}
        className={cx('input', className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...rest}
      />
      <FieldMeta hint={hint} hintId={hintId} error={error} errorId={errorId} />
    </div>
  );
});

export type SelectOption = { value: string; label: string; disabled?: boolean };
export type SelectProps = Described &
  SelectHTMLAttributes<HTMLSelectElement> & { options: SelectOption[]; placeholder?: string };

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, hint, error, id, className, options, placeholder, 'aria-describedby': extra, ...rest },
  ref,
) {
  const { inputId, hintId, errorId, describedBy } = useDescribedBy(id, hint, error, extra);
  return (
    <div className="field">
      <label htmlFor={inputId}>{label}</label>
      <select
        ref={ref}
        id={inputId}
        className={cx('input', className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...rest}
      >
        {placeholder ? <option value="">{placeholder}</option> : null}
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
      <FieldMeta hint={hint} hintId={hintId} error={error} errorId={errorId} />
    </div>
  );
});

export type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  label: ReactNode;
  hint?: ReactNode;
};

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, hint, id, className, ...rest },
  ref,
) {
  const auto = useId();
  const inputId = id ?? `c${auto}`;
  const hintId = hint ? `${inputId}-hint` : undefined;
  return (
    <div className={cx('col', className)}>
      <label className="check-row" htmlFor={inputId}>
        <input ref={ref} id={inputId} type="checkbox" aria-describedby={hintId} {...rest} />
        <span>{label}</span>
      </label>
      {hint ? (
        <span id={hintId} className="hint">
          {hint}
        </span>
      ) : null}
    </div>
  );
});
