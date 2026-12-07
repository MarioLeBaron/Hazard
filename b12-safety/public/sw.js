/* B12 Safety service worker (hand-written, no build step).
 * - App code (/_next/static) : cache-first (file names are content-hashed)
 * - Pages (navigations)      : network-first, cached copy when there's no signal
 * - API + Supabase           : never cached here (the app keeps its own data in IndexedDB)
 */
const VERSION = "v1";
const STATIC = `b12-static-${VERSION}`;
const PAGES = `b12-pages-${VERSION}`;
const PRECACHE = ["/login", "/manifest.webmanifest", "/brand/b12-logo.png", "/brand/icon-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(PAGES).then((c) => c.addAll(PRECACHE)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (!k.endsWith(VERSION)) await caches.delete(k);
    await self.clients.claim();
  })());
});

const isRsc = (req, url) => req.headers.get("RSC") === "1" || url.searchParams.has("_rsc");

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase, videos: straight to network
  if (url.pathname.startsWith("/api/") || url.pathname === "/sw.js") return;

  if (url.pathname.startsWith("/_next/static/")) {
    e.respondWith(caches.open(STATIC).then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    }));
    return;
  }

  if (req.mode === "navigate" && !isRsc(req, url)) {
    e.respondWith((async () => {
      const c = await caches.open(PAGES);
      try {
        const res = await fetch(req);
        if (res.ok && !res.redirected) c.put(url.pathname, res.clone());
        return res;
      } catch {
        return (await c.match(url.pathname)) || (await c.match("/home")) || (await c.match("/login")) || Response.error();
      }
    })());
    return;
  }

  if (url.pathname.startsWith("/brand/") || url.pathname === "/manifest.webmanifest") {
    e.respondWith(caches.open(PAGES).then(async (c) => {
      const hit = await c.match(req);
      const net = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    }));
  }
});
