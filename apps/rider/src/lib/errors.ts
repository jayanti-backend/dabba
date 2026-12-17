import { ApiError } from './api';

export const defaultAuthErrors: Record<string, string> = {
  VALIDATION_FAILED: 'Please check the number and try again.',
  RATE_LIMITED: 'Too many attempts. Please wait a few minutes and try again.',
  OTP_RATE_LIMITED: 'Too many attempts. Please wait a few minutes and try again.',
  OTP_INVALID: "That code isn't right. Check the SMS and try again.",
  OTP_EXPIRED: 'That code has expired. Tap "Resend code" for a new one.',
  OTP_ATTEMPTS_EXCEEDED: 'Too many wrong codes. Request a new code.',
  USER_BLOCKED: 'This account is blocked. Please contact support.',
  ROLE_CONFLICT: 'This number is registered for a different Dabba app.',
  SIGNUP_ROLE_REQUIRED: 'This number is not registered for this app.',
  NOT_ADMIN: 'This number does not have admin access.',
  TOTP_INVALID: "That authenticator code isn't right. Try the current code.",
  NETWORK: "Couldn't reach Dabba. Check your connection and try again.",
};

/** Map an API/network error to plain, non-blaming copy (ui-system.md §7). */
export function friendlyError(e: unknown, table: Record<string, string> = defaultAuthErrors): Error {
  if (e instanceof ApiError) return new Error(table[e.code] ?? e.message);
  if (e instanceof TypeError) return new Error(table.NETWORK ?? 'Network error');
  return e instanceof Error ? e : new Error(String(e));
}
