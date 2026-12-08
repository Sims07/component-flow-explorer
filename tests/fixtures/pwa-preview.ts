import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

const appPath = "/component-flow-explorer/";
const contentTypes = new Map([
  ["index.html", "text/html; charset=utf-8"],
  ["manifest.webmanifest", "application/manifest+json"],
  ["flow-explorer-sw.js", "text/javascript; charset=utf-8"],
  ["flow-explorer-icon.svg", "image/svg+xml"],
  ["flow-explorer-192.png", "image/png"],
  ["flow-explorer-512.png", "image/png"],
]);

/** Serve the sealed build under the exact GitHub Pages project subpath, with a second same-origin app. */
export async function startPwaPreview() {
  let appOffline = false;
  let override: ReadonlyMap<string, string> = new Map();
  const server = createServer((request, response) => {
    const path = new URL(request.url ?? "/", "http://127.0.0.1").pathname;
    response.setHeader("Cache-Control", "no-store");
    if (path === "/neighbor/" || path === "/" || path === appPath + "other.html") {
      response.setHeader("Content-Type", "text/html; charset=utf-8");
      response.end("<!doctype html><title>Other application</title>");
    } else if (path === "/other-sw.js" || path === "/neighbor/other-sw.js" || path === appPath + "other-sw.js") {
      response.setHeader("Content-Type", "text/javascript; charset=utf-8");
      response.end('self.addEventListener("install", (event) => event.waitUntil(self.skipWaiting()));');
    } else if (path.startsWith(appPath)) {
      if (appOffline) {
        request.socket.destroy();
        return;
      }
      const name = path.slice(appPath.length) || "index.html";
      const contentType = contentTypes.get(name);
      if (contentType) {
        response.setHeader("Content-Type", contentType);
        const replacement = override.get(name);
        if (replacement !== undefined) {
          response.end(replacement);
          return;
        }
        void readFile("dist/" + name).then(
          (body) => response.end(body),
          () => {
            response.statusCode = 404;
            response.end();
          },
        );
      } else {
        response.statusCode = 404;
        response.end();
      }
    } else {
      response.statusCode = 404;
      response.end();
    }
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const origin = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
  return {
    origin,
    appUrl: origin + appPath,
    setAppOffline(value: boolean) {
      appOffline = value;
    },
    serveRelease(html: string, worker: string) {
      override = new Map([
        ["index.html", html],
        ["flow-explorer-sw.js", worker],
      ]);
    },
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
        server.closeAllConnections();
      }),
  };
}
