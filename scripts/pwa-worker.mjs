/* Only the static shell is cached. Imported documents and exports never reach this worker. */
const revision = "__FLOW_EXPLORER_REVISION__";
const scope = new URL(self.registration.scope);
const cachePrefix = "component-flow-explorer:app-shell:" + encodeURIComponent(scope.href) + ":";
const cacheName = cachePrefix + revision;
const shell = new URL("index.html", scope);
const assets = new Set(
  ["manifest.webmanifest", "flow-explorer-icon.svg", "flow-explorer-192.png", "flow-explorer-512.png"].map(
    (path) => new URL(path, scope).href,
  ),
);

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) =>
        cache.addAll(
          [shell.href, ...assets].map((url) => new Request(url, { cache: "reload", credentials: "same-origin" })),
        ),
      ),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((name) => name.startsWith(cachePrefix) && name !== cacheName).map((name) => caches.delete(name)),
        ),
      ),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== scope.origin) return;

  // Match only the application's two entry points, not neighboring apps or arbitrary downloads.
  if (request.mode === "navigate" && (url.pathname === scope.pathname || url.pathname === shell.pathname)) {
    event.respondWith(
      fetch(request).catch(async () => (await (await caches.open(cacheName)).match(shell.href)) ?? Response.error()),
    );
  } else if (assets.has(url.href)) {
    event.respondWith((async () => (await (await caches.open(cacheName)).match(url.href)) ?? fetch(request))());
  }
});
