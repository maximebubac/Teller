/*
 * Teller – Service Worker (von Hand geschrieben, ohne Bibliothek: es werden nur drei einfache Regeln gebraucht).
 *
 * - Seiten (Navigation): erst Netz, bei Ausfall die zuletzt gespeicherte Fassung, sonst /offline.html.
 *   Plan und Einkaufsliste werden beim Installieren und danach regelmäßig im Hintergrund vorgemerkt.
 *   Wochenplan, Häkchen und Einstellungen liegen ohnehin im Browser (localStorage).
 * - Statische Dateien (/_next/static, Icons): erst Cache, sonst Netz – die Dateinamen enthalten einen Hash.
 * - Schnittstellen (/api) und Next-Datenabrufe (RSC) gehen immer ins Netz. Ohne Netz schlägt der
 *   Datenabruf fehl, Next lädt die Seite dann normal – und die kommt aus dem Seiten-Cache.
 */
const VERSION = "v1";
const PAGES = `teller-seiten-${VERSION}`;
const STATIC = `teller-dateien-${VERSION}`;
const OFFLINE_URL = "/offline.html";
const CORE_PAGES = ["/plan", "/liste"];
const MAX_PAGES = 40;
const MAX_STATIC = 300;
const REFRESH_EVERY_MS = 60 * 1000;

let lastRefresh = 0;

const isStaticPath = (path) => path.startsWith("/_next/static/") || path.startsWith("/icons/");

/** Holt /_next/static-Dateien aus einer HTML-Seite, damit die Seite auch offline vollständig ist. */
function assetsIn(html) {
  const found = new Set();
  for (const match of html.matchAll(/["'(](\/_next\/static\/[^"'()\s]+)["')]/g)) found.add(match[1]);
  return [...found];
}

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (const request of keys.slice(0, Math.max(0, keys.length - max))) await cache.delete(request);
}

async function cacheStatic(urls) {
  const cache = await caches.open(STATIC);
  await Promise.all(
    urls.map(async (url) => {
      try {
        const path = new URL(url, self.location.origin).pathname;
        if (!isStaticPath(path) || (await cache.match(path))) return;
        const response = await fetch(path);
        if (response.ok) await cache.put(path, response);
      } catch {
        /* einzelne Datei fehlt – beim nächsten Besuch erneut versuchen */
      }
    }),
  );
  await trim(STATIC, MAX_STATIC);
}

/** Lädt Plan und Liste frisch in den Seiten-Cache (mit Cookies, also passend zur eigenen PLZ). */
async function refreshCorePages() {
  lastRefresh = Date.now();
  const cache = await caches.open(PAGES);
  await Promise.all(
    CORE_PAGES.map(async (path) => {
      try {
        const response = await fetch(path, { credentials: "same-origin", cache: "no-store" });
        if (!response.ok || response.redirected) return;
        const html = await response.clone().text();
        await cache.put(path, response);
        await cacheStatic(assetsIn(html));
      } catch {
        /* offline – alte Fassung bleibt */
      }
    }),
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(PAGES);
      await cache.add(OFFLINE_URL);
      await cacheStatic(["/icons/icon-192.png"]);
      await refreshCorePages();
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([PAGES, STATIC]);
      for (const name of await caches.keys()) if (name.startsWith("teller-") && !keep.has(name)) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || typeof data !== "object") return;
  if (data.type === "dateien-merken" && Array.isArray(data.urls)) {
    event.waitUntil(cacheStatic(data.urls.filter((u) => typeof u === "string").slice(0, 200)));
  } else if (data.type === "seiten-aktualisieren" && Date.now() - lastRefresh > REFRESH_EVERY_MS) {
    event.waitUntil(refreshCorePages());
  }
});

async function pageResponse(request) {
  const url = new URL(request.url);
  const cache = await caches.open(PAGES);
  try {
    const response = await fetch(request);
    // Seiten mit Parametern (z. B. /teilen?url=…) werden nicht gespeichert.
    if (response.ok && response.type === "basic" && !url.search) {
      await cache.put(url.pathname, response.clone());
      await trim(PAGES, MAX_PAGES);
    }
    return response;
  } catch {
    const cached =
      (await cache.match(url.pathname)) ||
      (url.pathname === "/" ? await cache.match("/plan") : undefined);
    return cached || (await cache.match(OFFLINE_URL)) || Response.error();
  }
}

async function staticResponse(request) {
  const path = new URL(request.url).pathname;
  const cache = await caches.open(STATIC);
  const cached = await cache.match(path);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) await cache.put(path, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(pageResponse(request));
  } else if (isStaticPath(url.pathname)) {
    event.respondWith(staticResponse(request));
  }
});
