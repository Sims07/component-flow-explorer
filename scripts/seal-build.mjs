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
  "img-src data: blob:",
  "connect-src 'none'",
  // The bundled XLSX decompressor uses local Blob workers for large entries.
  "worker-src blob:",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");
writeFileSync(
  filename,
  html.replace("<head>", '<head><meta http-equiv="Content-Security-Policy" content="' + policy + '">'),
);
