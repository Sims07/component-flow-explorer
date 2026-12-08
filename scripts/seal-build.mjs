import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const filename = "dist/index.html";
const html = readFileSync(filename, "utf8");
const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)];
if (scripts.length !== 1 || /<script\b[^>]*\bsrc=/.test(html)) throw new Error("Expected one embedded script.");
if (/<link\b[^>]*rel=["']stylesheet["']/.test(html)) throw new Error("Unexpected external stylesheet.");
const hash = createHash("sha256").update(scripts[0][1]).digest("base64");
const policy = [
  "default-src 'none'",
  "script-src 'sha256-" + hash + "'",
  "style-src 'unsafe-inline'",
  "img-src data: blob: 'self'",
  "manifest-src 'self'",
  "connect-src 'none'",
  // The bundled XLSX decompressor uses Blob workers; the PWA worker is served on this origin.
  "worker-src blob: 'self'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");
const sealed = html.replace("<head>", '<head><meta http-equiv="Content-Security-Policy" content="' + policy + '">');
writeFileSync(filename, sealed);

const worker = readFileSync("scripts/pwa-worker.mjs", "utf8");
const revision = createHash("sha256").update(sealed).update(worker);
for (const name of ["manifest.webmanifest", "flow-explorer-icon.svg", "flow-explorer-192.png", "flow-explorer-512.png"])
  revision.update(readFileSync("dist/" + name));
writeFileSync("dist/flow-explorer-sw.js", worker.replace("__FLOW_EXPLORER_REVISION__", revision.digest("hex")));
