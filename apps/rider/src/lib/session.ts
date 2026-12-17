import { useSyncExternalStore } from 'react';

/**
 * In-memory session store (SEC-05: access/refresh tokens are NEVER persisted).
 *
 * RIDAPP-FR-3 (app opens offline): the last known *non-secret* rider profile (id + name only) is
 * cached in localStorage so an offline reload can still render the app. `offline` = the refresh
 * call could not reach the server; the rider is not bounced to /login.
 */
export type RiderProfile = { id: string; name?: string };

export type SessionState =
  | { status: 'unknown' }
  | { status: 'anonymous' }
  | { status: 'offline'; profile: RiderProfile | null }
  | { status: 'authenticated'; token: string; user: unknown };

export const PROFILE_KEY = 'dabba_rider_profile';

function toProfile(user: unknown): RiderProfile | null {
  if (!user || typeof user !== 'object') return null;
  const u = user as { id?: unknown; name?: unknown };
  if (typeof u.id !== 'string' || !u.id) return null;
  // Whitelist fields: never copy anything else (tokens, phone, etc.) into storage.
  return typeof u.name === 'string' ? { id: u.id, name: u.name } : { id: u.id };
}

function saveProfile(user: unknown) {
  const p = toProfile(user);
  if (!p) return;
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
  } catch {
    /* storage unavailable */
  }
}

export function loadProfile(): RiderProfile | null {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    return raw ? toProfile(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function dropProfile() {
  try {
    localStorage.removeItem(PROFILE_KEY);
  } catch {
    /* storage unavailable */
  }
}

let state: SessionState = { status: 'unknown' };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const session = {
  get: (): SessionState => state,
  getToken: (): string | null => (state.status === 'authenticated' ? state.token : null),
  setToken(token: string, user?: unknown) {
    const prevUser = state.status === 'authenticated' ? state.user : null;
    state = { status: 'authenticated', token, user: user ?? prevUser };
    saveProfile(state.user);
    emit();
  },
  /** Server rejected the session (401/403) or the rider logged out: forget the cached profile too. */
  clear() {
    dropProfile();
    state = { status: 'anonymous' };
    emit();
  },
  /** Refresh could not reach the server. An in-memory authenticated session is kept as-is. */
  markOffline() {
    if (state.status === 'authenticated' || state.status === 'offline') return;
    state = { status: 'offline', profile: loadProfile() };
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
