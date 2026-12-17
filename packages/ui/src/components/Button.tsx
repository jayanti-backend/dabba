import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cx } from '../cx';
import { Icon, type IconName } from '../Icon';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'success';
/** md = 44px (standard), lg = 56px (cook/rider simple density), xl = 64px (primary action in simple density). */
export type ButtonSize = 'md' | 'lg' | 'xl';

const VARIANT: Record<ButtonVariant, string> = {
  primary: 'btn-p',
  secondary: 'btn-s',
  danger: 'btn-d',
  ghost: 'btn-g',
  success: 'btn-ok',
};

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  /** Shows a spinner and sets aria-busy; button is disabled while loading. */
  loading?: boolean;
  icon?: IconName;
  children: ReactNode;
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', block, loading, icon, className, children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cx('btn', VARIANT[variant], size === 'lg' && 'btn-lg', size === 'xl' && 'btn-xl', block && 'btn-block', className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <span className="spin spin-sm" aria-hidden="true" /> : icon ? <Icon name={icon} /> : null}
      {children}
    </button>
  );
});

export type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  icon: IconName;
  /** Accessible name — required, icon-only buttons have no visible text. */
  label: string;
  variant?: ButtonVariant;
  size?: 'md' | 'lg';
};

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon, label, variant = 'ghost', size = 'md', className, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      className={cx('btn', 'btn-icon', VARIANT[variant], size === 'lg' && 'btn-lg', className)}
      {...rest}
    >
      <Icon name={icon} />
    </button>
  );
});
