/**
 * Minimal API client (T-004). Will be replaced by @dabba/api-client once that package lands.
 *
 * SEC-05: access token lives in memory only (never localStorage). Refresh token is the
 * httpOnly cookie `dabba_rt` (Path=/api/v1/auth), so auth calls use credentials:'include'
 * plus the CSRF header `X-Dabba-Client: 1`.
 */
import { session } from './session';

export const API_BASE = '/api/v1';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type Json = Record<string, unknown> | unknown[] | null;
export type RequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: Json;
  signal?: AbortSignal;
  /** Attach the bearer token and retry once after refresh on 401. Default true. */
  auth?: boolean;
  headers?: Record<string, string>;
};

const AUTH_HEADERS = { 'X-Dabba-Client': '1' };

async function parseError(res: Response): Promise<ApiError> {
  let code = `HTTP_${res.status}`;
  let message = res.statusText || 'Request failed';
  let details: unknown;
  try {
    const data = (await res.json()) as {
      error?: { code?: string; message?: string; details?: unknown };
      code?: string;
      message?: string;
    };
    const err = data.error ?? data;
    code = err.code ?? code;
    message = err.message ?? message;
    details = 'details' in err ? err.details : undefined;
  } catch {
    /* non-JSON body */
  }
  return new ApiError(res.status, code, message, details);
}

async function raw(path: string, opts: RequestOptions, token: string | null): Promise<Response> {
  const isAuthPath = path.startsWith('/auth/');
  const headers: Record<string, string> = { Accept: 'application/json', ...opts.headers };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (isAuthPath) Object.assign(headers, AUTH_HEADERS);
  if (token) headers.Authorization = `Bearer ${token}`;
  return fetch(`${API_BASE}${path}`, {
    method: opts.method ?? (opts.body !== undefined ? 'POST' : 'GET'),
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    signal: opts.signal,
    // Cookies only travel on /auth/* (CORS credentials are limited to that prefix server-side).
    credentials: isAuthPath ? 'include' : 'same-origin',
  });
}

export type RefreshResult = 'authenticated' | 'anonymous' | 'offline';

let refreshing: Promise<RefreshResult> | null = null;

/**
 * Exchange the httpOnly refresh cookie for a new access token. Single-flight.
 * The session is cleared ONLY when the server rejects the cookie (401/403). A network failure or
 * a 5xx means "can't tell right now": the result is 'offline' and the user stays where they are.
 */
export function refreshSession(): Promise<RefreshResult> {
  refreshing ??= (async (): Promise<RefreshResult> => {
    try {
      const res = await raw('/auth/refresh', { method: 'POST', body: {}, auth: false }, null);
      if (res.status === 401 || res.status === 403) {
        session.clear();
        return 'anonymous';
      }
      if (!res.ok) {
        session.markOffline();
        return 'offline';
      }
      const data = (await res.json()) as { accessToken: string; user?: unknown };
      session.setToken(data.accessToken, data.user);
      return 'authenticated';
    } catch {
      session.markOffline();
      return 'offline';
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

export async function api<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const useAuth = opts.auth !== false;
  let res = await raw(path, opts, useAuth ? session.getToken() : null);
  if (res.status === 401 && useAuth) {
    if ((await refreshSession()) === 'authenticated') res = await raw(path, opts, session.getToken());
  }
  if (!res.ok) throw await parseError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** Stable per-install id sent at OTP verify (not a secret). */
export function deviceFingerprint(): string {
  const KEY = 'dabba_device';
  try {
    let id = localStorage.getItem(KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    return 'unknown-device';
  }
}

// ---- auth endpoints (identity.md §API, SEC-05) ----

export type OtpRequestResponse = { challengeId: string; expiresAt: string; resendAfterSec: number };
export type VerifyResponse = {
  accessToken?: string;
  user?: unknown;
  isNew?: boolean;
  /** Admin only (SEC-03): a second factor is required before tokens are issued. */
  totpRequired?: boolean;
  totpChallengeId?: string;
};

export const auth = {
  requestOtp: (phone: string) =>
    api<OtpRequestResponse>('/auth/otp/request', { body: { phone }, auth: false }),
  verifyOtp: (challengeId: string, code: string, signupRole?: string) =>
    api<VerifyResponse>('/auth/otp/verify', {
      body: { challengeId, code, deviceFingerprint: deviceFingerprint(), ...(signupRole ? { signupRole } : {}) },
      auth: false,
    }),
  /** Assumed endpoint for admin TOTP (SEC-03); confirm with identity implementation. */
  verifyTotp: (totpChallengeId: string, code: string) =>
    api<VerifyResponse>('/auth/totp/verify', { body: { totpChallengeId, code }, auth: false }),
  logout: async () => {
    try {
      await api<void>('/auth/logout', { method: 'POST', body: {}, auth: false });
    } finally {
      session.clear();
    }
  },
};
