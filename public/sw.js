const cacheName = "habitvault-offline-v1";
const fallback = "/offline.html";
const routes = new Set(["/", "/habits", "/analytics", "/goals", "/settings"]);

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const response = await fetch(fallback, { credentials: "omit", cache: "no-store", redirect: "error" });
    if (!response.ok || !response.headers.get("content-type")?.startsWith("text/html") ||
        !(await response.clone().text()).includes('id="hv-offline"')) {
      throw new Error("Invalid offline document");
    }
    const cache = await caches.open(cacheName);
    await cache.put(fallback, response);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith("habitvault-offline-") && key !== cacheName)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || request.mode !== "navigate" || request.destination !== "document") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.search || !routes.has(url.pathname)) return;
  event.respondWith(fetch(request).catch(async () => {
    const page = await caches.match(fallback, { cacheName }).catch(() => undefined);
    return page || new Response("HabitVault is offline. Reconnect and refresh this page.", {
      status: 503, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }
    });
  }));
});
