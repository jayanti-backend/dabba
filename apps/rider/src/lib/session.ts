import { useSyncExternalStore } from 'react';

/** In-memory session store (SEC-05: access token never persisted). */
export type SessionState =
  | { status: 'unknown' }
  | { status: 'anonymous' }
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
  clear() {
    state = { status: 'anonymous' };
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
