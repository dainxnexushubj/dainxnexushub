import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import worker from "../src/worker.js";
import { resetRateLimits, securityHeaders } from "../src/defense.js";
import { createTestDb } from "./d1-adapter.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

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

function pngSize(filePath) {
  const buffer = readFileSync(filePath);
  assert.equal(buffer.subarray(1, 4).toString("ascii"), "PNG");
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20)
  };
}

function contentTypeFor(filePath) {
  if (filePath.endsWith(".html")) return "text/html; charset=utf-8";
  if (filePath.endsWith(".css")) return "text/css; charset=utf-8";
  if (filePath.endsWith(".js")) return "text/javascript; charset=utf-8";
  if (filePath.endsWith(".webmanifest")) return "application/octet-stream";
  if (filePath.endsWith(".svg")) return "image/svg+xml";
  if (filePath.endsWith(".png")) return "image/png";
  return "application/octet-stream";
}

function createAssets() {
  return {
    async fetch(request) {
      const url = new URL(request.url);
      const relative = url.pathname === "/" ? "index.html" : url.pathname.replace(/^\//, "");
      const filePath = join(root, relative);

      if (!relative || relative.includes("..") || !existsSync(filePath)) {
        return new Response("Not found", { status: 404 });
      }

      return new Response(readFileSync(filePath), {
        status: 200,
        headers: { "Content-Type": contentTypeFor(filePath) }
      });
    }
  };
}

function createEnv() {
  return {
    OWNER_ACCESS_KEY: "phase1-owner-test-key",
    ALLOWED_ORIGIN: "",
    DB: createTestDb(),
    ASSETS: createAssets()
  };
}

async function call(env, path, options = {}) {
  const request = new Request(`https://nexus.test${path}`, {
    method: options.method || "GET",
    headers: options.headers || {}
  });
  const response = await worker.fetch(request, env);
  const buffer = Buffer.from(await response.arrayBuffer());
  return { response, buffer, text: buffer.toString("utf8") };
}

function loadServiceWorker() {
  const listeners = {};
  const cacheStore = new Map();
  const fetchCalls = [];

  const cache = {
    async addAll(urls) {
      for (const url of urls) {
        cacheStore.set(url, new Response(`cached:${url}`, { status: 200 }));
      }
    },
    async put(request, response) {
      const key = typeof request === "string" ? request : new URL(request.url).pathname;
      cacheStore.set(key, response);
    },
    async match(request) {
      const key = typeof request === "string" ? request : new URL(request.url).pathname;
      return cacheStore.get(key);
    }
  };

  const context = {
    URL,
    Request,
    Response,
    Headers,
    caches: {
      async open() {
        return cache;
      },
      async keys() {
        return ["dainx-nexus-shell-v1"];
      },
      async delete() {
        return true;
      }
    },
    fetch: async (request) => {
      fetchCalls.push(request);
      return new Response("network", { status: 200 });
    },
    self: {
      location: { origin: "https://nexus.test" },
      skipWaiting() {},
      clients: { claim() {} },
      addEventListener(type, handler) {
        listeners[type] = handler;
      }
    }
  };

  vm.runInNewContext(readFileSync(join(root, "sw.js"), "utf8"), context);
  return { listeners, cacheStore, fetchCalls };
}

async function dispatchFetch(listeners, request) {
  let responded = false;
  let responsePromise = null;
  const event = {
    request,
    respondWith(value) {
      responded = true;
      responsePromise = Promise.resolve(value);
    }
  };
  listeners.fetch(event);
  return {
    responded,
    response: responsePromise ? await responsePromise : null
  };
}

describe("Installable PWA shell", () => {
  beforeEach(() => {
    resetRateLimits();
  });

  it("publishes a valid web app manifest with the required install fields", () => {
    const manifest = JSON.parse(readFileSync(join(root, "manifest.webmanifest"), "utf8"));

    assert.equal(manifest.name, "D.A.I.N.X. Nexus");
    assert.equal(manifest.short_name, "DAINX Nexus");
    assert.equal(manifest.start_url, "/");
    assert.equal(manifest.scope, "/");
    assert.equal(manifest.display, "standalone");
    assert.equal(manifest.orientation, "portrait-primary");
    assert.equal(manifest.background_color, "#080c09");
    assert.equal(manifest.theme_color, "#080c09");

    const icons = manifest.icons || [];
    assert.ok(icons.some((icon) => icon.src === "/icons/icon-192.png" && icon.sizes === "192x192"));
    assert.ok(icons.some((icon) => icon.src === "/icons/icon-512.png" && icon.sizes === "512x512"));
    assert.ok(icons.some((icon) => icon.src === "/icons/icon-maskable-512.png" && icon.purpose === "maskable"));
  });

  it("ships the required dark-green icon files at the expected sizes", () => {
    assert.deepEqual(pngSize(join(root, "icons/icon-192.png")), { width: 192, height: 192 });
    assert.deepEqual(pngSize(join(root, "icons/icon-512.png")), { width: 512, height: 512 });
    assert.deepEqual(pngSize(join(root, "icons/icon-maskable-512.png")), { width: 512, height: 512 });
    assert.deepEqual(pngSize(join(root, "icons/apple-touch-icon.png")), { width: 180, height: 180 });

    const favicon = readFileSync(join(root, "icons/favicon.svg"), "utf8");
    assert.match(favicon, /<svg/);
    assert.match(favicon, /#050a07/);
    assert.match(favicon, /DX/);
  });

  it("links the manifest, icons, and iOS standalone tags from index.html", () => {
    const html = readFileSync(join(root, "index.html"), "utf8");

    assert.match(html, /<link rel="manifest" href="\/manifest\.webmanifest">/);
    assert.match(html, /<link rel="icon" type="image\/svg\+xml" href="\/icons\/favicon\.svg">/);
    assert.match(html, /<link rel="apple-touch-icon" href="\/icons\/apple-touch-icon\.png">/);
    assert.match(html, /<meta name="theme-color" content="#080c09">/);
    assert.match(html, /<meta name="apple-mobile-web-app-capable" content="yes">/);
    assert.match(html, /<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">/);
    assert.match(html, /<meta name="apple-mobile-web-app-title" content="DAINX Nexus">/);
    assert.match(html, /id="install-app"/);
    assert.match(html, /class="install-app hidden"/);
  });

  it("registers the service worker and keeps the install button hidden until prompted", () => {
    const syntax = spawnSync(process.execPath, ["--check", join(root, "script.js")], {
      encoding: "utf8"
    });
    assert.equal(syntax.status, 0, syntax.stderr);

    const frontend = readFileSync(join(root, "script.js"), "utf8");
    assert.match(frontend, /navigator\.serviceWorker\.register\("\/sw\.js"\)/);
    assert.match(frontend, /beforeinstallprompt/);
    assert.match(frontend, /install-app/);
  });

  it("bypasses API, non-GET, and private-header requests in the service worker", async () => {
    const source = readFileSync(join(root, "sw.js"), "utf8");
    assert.match(source, /\/api\//);
    assert.equal(source.includes("cache.put") && source.includes("/api/missions"), false);

    const { listeners, cacheStore } = loadServiceWorker();
    const installEvent = {
      waitUntil(promise) {
        this.pending = promise;
      }
    };
    listeners.install(installEvent);
    await installEvent.pending;

    for (const asset of SHELL_ASSETS) {
      assert.equal(cacheStore.has(asset), true, `missing cached shell asset ${asset}`);
    }
    assert.equal([...cacheStore.keys()].some((key) => String(key).startsWith("/api")), false);

    const apiGet = await dispatchFetch(
      listeners,
      new Request("https://nexus.test/api/ranger/status")
    );
    const apiAuth = await dispatchFetch(
      listeners,
      new Request("https://nexus.test/api/missions", {
        headers: { Authorization: "Bearer secret-token" }
      })
    );
    const privateShell = await dispatchFetch(
      listeners,
      new Request("https://nexus.test/index.html", {
        headers: { "X-Owner-Passcode": "secret-token" }
      })
    );
    const postShell = await dispatchFetch(
      listeners,
      new Request("https://nexus.test/script.js", { method: "POST" })
    );
    const shellGet = await dispatchFetch(
      listeners,
      new Request("https://nexus.test/styles.css")
    );

    assert.equal(apiGet.responded, false);
    assert.equal(apiAuth.responded, false);
    assert.equal(privateShell.responded, false);
    assert.equal(postShell.responded, false);
    assert.equal(shellGet.responded, true);
    assert.equal(await shellGet.response.text(), "network");
    assert.equal([...cacheStore.keys()].some((key) => String(key).includes("/api")), false);
  });

  it("serves PWA assets with installable MIME types and CSP directives", async () => {
    const env = createEnv();
    const csp = securityHeaders()["Content-Security-Policy"];

    assert.match(csp, /manifest-src 'self'/);
    assert.match(csp, /worker-src 'self'/);
    assert.match(csp, /img-src 'self' data:/);
    assert.match(csp, /default-src 'self'/);
    assert.equal(csp.includes("unsafe-inline"), false);
    assert.equal(csp.includes("unsafe-eval"), false);

    const manifest = await call(env, "/manifest.webmanifest");
    const sw = await call(env, "/sw.js");
    const icon = await call(env, "/icons/icon-192.png");
    const apple = await call(env, "/icons/apple-touch-icon.png");
    const favicon = await call(env, "/icons/favicon.svg");
    const home = await call(env, "/");
    const status = await call(env, "/api/ranger/status");

    assert.equal(manifest.response.status, 200);
    assert.match(manifest.response.headers.get("Content-Type") || "", /application\/manifest\+json/);
    assert.equal(JSON.parse(manifest.text).short_name, "DAINX Nexus");

    assert.equal(sw.response.status, 200);
    assert.match(sw.response.headers.get("Content-Type") || "", /javascript/);
    assert.equal(sw.response.headers.get("Service-Worker-Allowed"), "/");
    assert.match(sw.text, /pathname\.startsWith\("\/api\/"\)/);

    assert.equal(icon.response.status, 200);
    assert.equal(icon.response.headers.get("Content-Type"), "image/png");
    assert.equal(apple.response.headers.get("Content-Type"), "image/png");
    assert.equal(favicon.response.headers.get("Content-Type"), "image/svg+xml");

    assert.equal(home.response.status, 200);
    assert.match(home.response.headers.get("Content-Security-Policy") || "", /manifest-src 'self'/);
    assert.match(home.response.headers.get("Content-Security-Policy") || "", /worker-src 'self'/);
    assert.equal(home.response.headers.get("X-Frame-Options"), "DENY");

    assert.equal(status.response.status, 200);
    assert.match(status.response.headers.get("Content-Security-Policy") || "", /worker-src 'self'/);
    assert.equal(status.response.headers.get("X-Content-Type-Options"), "nosniff");
  });
});
