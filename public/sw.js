const shell = "eprezent-shell-2";
const offlinePage = "/offline";

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(shell);
    const page = await fetch(offlinePage);
    if (!page.ok) throw new Error("Offline screen unavailable");
    const html = await page.clone().text();
    const assets = [...html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)].map(match => match[1]);
    await cache.addAll([...new Set(assets)]);
    await cache.put(offlinePage, page);
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith("eprezent-shell-") && name !== shell) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || request.method !== "GET") return;
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(caches.match(request, { cacheName: shell }).then(asset => asset ?? fetch(request)));
    return;
  }
  if (request.mode !== "navigate" || (url.pathname !== "/orar" && !/^\/prezenta\/[^/]+\/proiectie$/.test(url.pathname))) return;
  event.respondWith(fetch(request).catch(() => caches.match(offlinePage, { cacheName: shell })));
});
