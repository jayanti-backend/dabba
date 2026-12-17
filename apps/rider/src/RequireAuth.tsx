import { useEffect, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { ErrorState, Page, Spinner } from '@dabba/ui';
import { refreshSession } from './lib/api';
import { session, useSession } from './lib/session';

/**
 * Protected route: on first load tries a silent cookie refresh.
 * - 401/403 from refresh → /login (return path keeps pathname + query string).
 * - Network failure / 5xx (RIDAPP-FR-3): if this device has a cached rider profile, render the app
 *   in offline mode (Layout shows the offline bar) and silently retry the refresh when back online.
 *   With no cached profile there is nothing to show, so offer a Retry — never bounce to /login.
 */
export function RequireAuth({ children }: { children: ReactNode }) {
  const s = useSession();
  const location = useLocation();
  useEffect(() => {
    if (s.status === 'unknown') void refreshSession();
    if (s.status !== 'offline') return;
    // Keep the app mounted while re-checking (no spinner flash, no lost screen state).
    const onOnline = () => void refreshSession();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [s.status]);
  if (s.status === 'unknown') return <Spinner label="Checking your session" />;
  if (s.status === 'anonymous')
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  if (s.status === 'offline' && !s.profile)
    return (
      <main>
        <Page title="You're offline">
          <ErrorState title="Couldn't check your session" onRetry={() => session.recheck()}>
            Connect to the internet once to load your route on this phone.
          </ErrorState>
        </Page>
      </main>
    );
  return <>{children}</>;
}
