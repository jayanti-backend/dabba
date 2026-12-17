import { Link } from 'react-router';
import type { LinkComponent } from '@dabba/ui';

/** Adapter so @dabba/ui navs (router-agnostic) use client-side routing. */
export const RouterLink: LinkComponent = ({ href, children, ...rest }) => (
  <Link to={href} {...rest}>
    {children}
  </Link>
);
