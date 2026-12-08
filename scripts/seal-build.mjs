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
const worker = readFileSync("scripts/pwa-worker.mjs", "utf8");
const assets = ["manifest.webmanifest", "flow-explorer-icon.svg", "flow-explorer-192.png", "flow-explorer-512.png"].map(
  (name) => readFileSync("dist/" + name),
);
function fingerprint(...contents) {
  const digest = createHash("sha256");
  for (const content of contents) digest.update(content);
  return digest.digest("hex");
}

const baseVersion = JSON.parse(readFileSync("package.json", "utf8")).version;
if (typeof baseVersion !== "string" || !/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9.-]+)?$/.test(baseVersion))
  throw new Error("Invalid package version.");
const commit = process.env.GITHUB_SHA ?? "";
const label = /^[a-fA-F0-9]{40}$/.test(commit)
  ? commit.slice(0, 7).toLowerCase()
  : "local." + fingerprint(html, policy, worker, ...assets).slice(0, 7);
const version = baseVersion + "+" + label;
if (!html.includes("<head>")) throw new Error("Missing HTML head.");
const sealed = html.replace(
  "<head>",
  '<head><meta http-equiv="Content-Security-Policy" content="' +
    policy +
    '">' +
    '<meta name="component-flow-explorer-version" content="' +
    version +
    '">',
);
writeFileSync(filename, sealed);

const revision = fingerprint(sealed, worker, ...assets);
writeFileSync(
  "dist/flow-explorer-sw.js",
  worker.replace("__FLOW_EXPLORER_REVISION__", revision).replace("__FLOW_EXPLORER_SHELL_HASH__", fingerprint(sealed)),
);
