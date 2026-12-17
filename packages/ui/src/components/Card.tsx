import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../cx';

export type CardProps = HTMLAttributes<HTMLElement> & {
  title?: ReactNode;
  /** Heading level for the title (default h2). */
  titleAs?: 'h2' | 'h3' | 'h4';
  alt?: boolean;
  as?: 'section' | 'div' | 'article' | 'li';
};

export function Card({ title, titleAs = 'h2', alt, as = 'section', className, children, ...rest }: CardProps) {
  const Tag = as;
  const H = titleAs;
  return (
    <Tag className={cx('card', alt && 'alt', className)} {...rest}>
      {title ? <H className="card-title">{title}</H> : null}
      {children}
    </Tag>
  );
}
