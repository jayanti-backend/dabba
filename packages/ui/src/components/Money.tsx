import { cx } from '../cx';
import { formatINR } from '../money';

export type MoneyProps = {
  /** Integer paise. Floats throw. */
  paise: number;
  /** Prefix positive amounts with "+" (e.g. credits). */
  signed?: boolean;
  className?: string;
};

export function Money({ paise, signed, className }: MoneyProps) {
  const text = formatINR(paise);
  return <span className={cx('money', className)}>{signed && paise > 0 ? `+${text}` : text}</span>;
}
