// sw.js — service worker minimal (rend la télécommande installable). Aucune donnée mise en cache.
// Conçu par Tom Rougeaud ; code écrit avec Claude (Sonnet 5.5).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
