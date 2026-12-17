/* Dabba Rider service worker — PLACEHOLDER (T-004).
   App-shell caching, IndexedDB outbox and background sync arrive in T-403 (app-rider.md RIDAPP-FR-3).
   No skipWaiting here: a new SW must wait until the outbox is empty or the next launch. */
self.addEventListener('install', () => {});
self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});
