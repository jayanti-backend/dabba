import { useSyncExternalStore } from 'react';

/**
 * In-memory session store (SEC-05: access token never persisted).
 * `offline` = the refresh call could not reach the server (network error / 5xx); the user is
 * neither confirmed signed-in nor signed-out, so we must not bounce them to /login.
 */
export type SessionState =
  | { status: 'unknown' }
  | { status: 'anonymous' }
  | { status: 'offline' }
  | { status: 'authenticated'; token: string; user: unknown };

let state: SessionState = { status: 'unknown' };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const session = {
  get: (): SessionState => state,
  getToken: (): string | null => (state.status === 'authenticated' ? state.token : null),
  setToken(token: string, user?: unknown) {
    const prevUser = state.status === 'authenticated' ? state.user : null;
    state = { status: 'authenticated', token, user: user ?? prevUser };
    emit();
  },
  /** Server rejected the session (401/403) or the user logged out. */
  clear() {
    state = { status: 'anonymous' };
    emit();
  },
  /** Refresh could not reach the server. An in-memory authenticated session is kept as-is. */
  markOffline() {
    if (state.status === 'authenticated' || state.status === 'offline') return;
    state = { status: 'offline' };
    emit();
  },
  /** Go back to `unknown` so RequireAuth re-runs the silent refresh (Retry). */
  recheck() {
    state = { status: 'unknown' };
    emit();
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  /** Test helper. */
  reset() {
    state = { status: 'unknown' };
    emit();
  },
};

export function useSession(): SessionState {
  return useSyncExternalStore(session.subscribe, session.get, session.get);
}
