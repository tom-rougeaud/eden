/*
 * Projet : Le QG d’Eden  ·  Version : 2.10.0  ·  Date : 30/12/2026
 * Auteur : Tom Rougeaud  ·  Licence : CC BY-NC 4.0
 * Réalisé avec l’aide de l’IA : Claude Opus 5.6 (Anthropic)
 * Rôle : faire marcher l’appli hors ligne. La page vient du réseau en priorité (toujours à jour), puis du cache.
 */
const CACHE = "eden-2.10.0";                 // à changer à chaque publication
const BASE = ["./", "manifest.webmanifest", "images/icone-192.png", "images/favicon-32.png", "histoires/snipers/couverture.jpg", "histoires/armes-allemandes/couverture.jpg", "histoires/edens-war/couverture.jpg", "images/edens-war.svg", "histoires/taupe-gun/couverture.jpg", "images/taupe-gun.svg", "histoires/quiz/couverture.jpg", "images/quiz.svg", "modeles/vignettes/glock-mains.webp", "modeles/lee-enfield.glb", "images/icone.svg"].concat(["lee-enfield", "fusil-lunette", "soldat-camoufle", "hk-g28", "ksr-29", "nemesis"].map((n) => "modeles/vignettes/" + n + ".webp"), ["lee-enfield", "carcano", "tireur-1944", "hk-g28"].map((n) => "histoires/snipers/photos/" + n + ".jpg"));

self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((l) => Promise.all(l.filter((n) => n.startsWith("eden-") && n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  if (e.request.mode === "navigate") {
    // « ?h=… » change selon le tag : la page est toujours la même, rangée sous « ./ ».
    e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const copie = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put("./", copie))); } return r; }).catch(() => caches.match("./")));
    return;
  }
  if (e.request.headers.has("range")) return;                   // lecture audio par morceaux : laissée au navigateur
  // Les modèles et les images sont gardés après leur première ouverture, pour la fois suivante sans réseau.
  e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then((n) => {
    if (n.ok && /\/(modeles|histoires)\//.test(u.pathname) && !/(audio\.mp3|video\.mp4)$/.test(u.pathname)) { const copie = n.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copie))); }
    return n;
  })));
});
