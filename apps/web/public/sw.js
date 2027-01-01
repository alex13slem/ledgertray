// Minimal LedgerTray service worker enabling standalone PWA installation
// without caching private API responses, session cookies, or receipt data.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});
