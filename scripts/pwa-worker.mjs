/* Only the static shell is cached. Imported documents and exports never reach this worker. */
const revision = "__FLOW_EXPLORER_REVISION__";
const shellHash = "__FLOW_EXPLORER_SHELL_HASH__";
const activationCommand = "component-flow-explorer:activate-update:v1";
const scope = new URL(self.registration.scope);
const cachePrefix = "component-flow-explorer:app-shell:" + encodeURIComponent(scope.href) + ":";
const cacheName = cachePrefix + revision;
const shell = new URL("index.html", scope);
const assets = new Set(
  ["manifest.webmanifest", "flow-explorer-icon.svg", "flow-explorer-192.png", "flow-explorer-512.png"].map(
    (path) => new URL(path, scope).href,
  ),
);

async function installShell() {
  const cache = await caches.open(cacheName);
  try {
    await cache.addAll(
      [shell.href, ...assets].map((url) => new Request(url, { cache: "reload", credentials: "same-origin" })),
    );
    // Reject a partially published release rather than activating with a different version of the page.
    const response = await cache.match(shell.href);
    if (!response) throw new Error("Shell not cached.");
    const digest = await crypto.subtle.digest("SHA-256", await response.arrayBuffer());
    const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
    if (hash !== shellHash) throw new Error("Shell version mismatch.");
  } catch (error) {
    await caches.delete(cacheName);
    throw error;
  }
}

function isAppPage(url) {
  return url.origin === scope.origin && (url.pathname === scope.pathname || url.pathname === shell.pathname);
}

self.addEventListener("install", (event) => {
  event.waitUntil(installShell());
});

self.addEventListener("message", (event) => {
  if (event.data?.type === activationCommand && event.source?.url && isAppPage(new URL(event.source.url))) {
    event.waitUntil(self.skipWaiting());
  }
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
  if (request.mode === "navigate" && isAppPage(url)) {
    // Serve the version owned by this worker until an updated worker is activated.
    event.respondWith((async () => (await (await caches.open(cacheName)).match(shell.href)) ?? fetch(request))());
  } else if (assets.has(url.href)) {
    event.respondWith((async () => (await (await caches.open(cacheName)).match(url.href)) ?? fetch(request))());
  }
});
