/**
 * Service worker registration hook (placeholder). Offline logic — shell cache, outbox,
 * update-when-outbox-empty — is T-403. Registers only in production builds.
 */
export type SwRegistrationResult = 'registered' | 'unsupported' | 'skipped' | 'failed';

export async function registerServiceWorker(
  opts: { url?: string; enabled?: boolean } = {},
): Promise<SwRegistrationResult> {
  const { url = '/sw.js', enabled = import.meta.env.PROD } = opts;
  if (!enabled) return 'skipped';
  if (!('serviceWorker' in navigator)) return 'unsupported';
  try {
    await navigator.serviceWorker.register(url, { scope: '/' });
    // Ask the browser not to evict route/outbox storage (app-rider.md §11).
    await navigator.storage?.persist?.().catch(() => false);
    return 'registered';
  } catch (e) {
    console.warn('Service worker registration failed', e);
    return 'failed';
  }
}
