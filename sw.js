// D.A.I.N.X. Nexus
// Lightweight installable shell service worker.
// Network-first for public static assets only. Never cache /api/* or private data.

const CACHE_NAME = "dainx-nexus-shell-v1";
const SHELL_ASSETS = [
  "/",
  "/index.html",
  "/styles.css",
  "/script.js",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
  "/icons/favicon.svg"
];

function hasPrivateHeaders(request) {
  return request.headers.has("Authorization") || request.headers.has("X-Owner-Passcode");
}

function isApiPath(pathname) {
  return pathname === "/api" || pathname.startsWith("/api/");
}

function isShellAsset(pathname) {
  return SHELL_ASSETS.includes(pathname) || pathname.startsWith("/icons/");
}

function shouldBypass(request) {
  if (request.method !== "GET") {
    return true;
  }

  if (hasPrivateHeaders(request)) {
    return true;
  }

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return true;
  }

  if (isApiPath(url.pathname)) {
    return true;
  }

  if (request.mode === "navigate") {
    return url.pathname !== "/" && url.pathname !== "/index.html";
  }

  return !isShellAsset(url.pathname);
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME);

  try {
    const response = await fetch(request);
    if (response && response.ok && request.method === "GET" && !hasPrivateHeaders(request)) {
      const url = new URL(request.url);
      if (!isApiPath(url.pathname) && isShellAsset(url.pathname)) {
        await cache.put(request, response.clone());
      }
    }
    return response;
  } catch (error) {
    const cached = await cache.match(request);
    if (cached) {
      return cached;
    }

    if (request.mode === "navigate") {
      const fallback = (await cache.match("/")) || (await cache.match("/index.html"));
      if (fallback) {
        return fallback;
      }
    }

    throw error;
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (shouldBypass(event.request)) {
    return;
  }

  event.respondWith(networkFirst(event.request));
});
