import { useEffect, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { ErrorState, Page, Spinner } from '@dabba/ui';
import { refreshSession } from './lib/api';
import { session, useSession } from './lib/session';

/**
 * Protected route: on first load tries a silent cookie refresh.
 * - 401/403 from refresh → /login (return path keeps pathname + query string).
 * - Network failure / 5xx → stay on the page with a Retry; re-check automatically when back online.
 */
export function RequireAuth({ children }: { children: ReactNode }) {
  const s = useSession();
  const location = useLocation();
  useEffect(() => {
    if (s.status === 'unknown') void refreshSession();
    if (s.status !== 'offline') return;
    const onOnline = () => session.recheck();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [s.status]);
  if (s.status === 'unknown') return <Spinner label="Checking your session" />;
  if (s.status === 'anonymous')
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  if (s.status === 'offline')
    return (
      <main>
        <Page title="You're offline">
          <ErrorState title="Couldn't check your session" onRetry={() => session.recheck()}>
            We couldn't reach Dabba. Check your connection and try again.
          </ErrorState>
        </Page>
      </main>
    );
  return <>{children}</>;
}
