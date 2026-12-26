// Service worker for the member app (roadmap 0.21).
//
// What it keeps, and nothing else:
//   - the app's build files (/_next/static), icons and logos: shared by everyone, no personal data
//   - /offline: shown when an /app screen is opened with no connection
// Member pages (/app/...) hold personal data such as giving history, so they always come from the
// network and are never cached here; offline copies of personal data are 0.23's job, kept per account.
// Everything else passes straight through: other methods, other sites (Supabase, Turnstile, Resend),
// sign-in pages, /admin, /auth, /api, public forms and Next's data requests.

const VERSION = "v1";
const CACHE = `thcc-shell-${VERSION}`;
const OFFLINE_URL = "/offline";
const PRECACHE = [OFFLINE_URL, "/icons/icon-192.png"];
const MAX_ENTRIES = 300;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// The app asks for this on sign-out, so nothing is left behind for the next person.
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "clear-caches") {
    event.waitUntil(caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))));
  }
});

function isShared(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/logo-black.png" ||
    url.pathname === "/logo-white.png"
  );
}

function isMemberScreen(url) {
  return url.pathname === "/app" || url.pathname.startsWith("/app/");
}

async function trim(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_ENTRIES; i++) await cache.delete(keys[i]);
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Build files and icons never change at the same address: use the saved copy when there is one.
  if (isShared(url)) {
    event.respondWith(
      caches.open(CACHE).then(async (cache) => {
        const saved = await cache.match(request);
        if (saved) return saved;
        const response = await fetch(request);
        if (response.ok && response.type === "basic") {
          await cache.put(request, response.clone());
          trim(cache);
        }
        return response;
      }),
    );
    return;
  }

  // Opening a member screen: always the live page; the offline screen only when there is no network.
  if (request.mode === "navigate" && isMemberScreen(url)) {
    event.respondWith(
      fetch(request).catch(
        async () =>
          (await caches.match(OFFLINE_URL)) ||
          new Response("You're offline. Check your connection and try again.", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          }),
      ),
    );
  }
  // Anything else is left to the browser, uncached.
});
