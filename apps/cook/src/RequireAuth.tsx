import { useEffect, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { Spinner } from '@dabba/ui';
import { refreshSession } from './lib/api';
import { useSession } from './lib/session';

/** Protected route: on first load tries a silent cookie refresh, else redirects to /login. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const s = useSession();
  const location = useLocation();
  useEffect(() => {
    if (s.status === 'unknown') void refreshSession();
  }, [s.status]);
  if (s.status === 'unknown') return <Spinner label="Checking your session" />;
  if (s.status === 'anonymous') return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <>{children}</>;
}
