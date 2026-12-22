const CACHE_NAME = "mandira-kurban-v2";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  // iOS Safari / WebKit: navigasyon isteklerini (özellikle /panel -> 307 /panel/giris
  // yönlendirmelerini) Service Worker içinden respondWith ile döndürmek
  // "Response served by service worker has redirections" hatasına yol açıp sayfayı kilitler.
  if (request.mode === "navigate") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  if (url.searchParams.has("_rsc")) return;
  if (url.pathname === "/panel" || url.pathname.startsWith("/panel/")) return;

  // Çevrimdışı durumda undefined yerine geçerli Response döndür (Safari TypeError engeli).
  event.respondWith(
    fetch(request).catch(
      () => new Response("", { status: 503, statusText: "Offline" })
    )
  );
});
