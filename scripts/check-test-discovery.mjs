import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import path from "node:path";
import { missingSuites } from "./discovery.mjs";

const all = readdirSync("tests", { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => path.join(entry.parentPath, entry.name).split(path.sep).join("/"));
const unit = all.filter((file) => file.endsWith(".test.ts"));
const browser = all.filter((file) => file.endsWith(".spec.ts")).map((file) => file.replace(/^tests\/e2e\//, ""));

function check(command, args, expected) {
  const run = spawnSync(command, args, { encoding: "utf8", shell: process.platform === "win32" });
  if (run.status !== 0 || !run.stdout) throw new Error(run.stderr || "Test discovery failed.");
  const missing = missingSuites(expected, run.stdout);
  if (missing.length) throw new Error("Undiscovered suites: " + missing.join(", "));
}

check("npx", ["--no-install", "vitest", "list", "--filesOnly"], unit);
check("npx", ["--no-install", "playwright", "test", "--list", "--project=chromium"], browser);
check("npx", ["--no-install", "playwright", "test", "--list", "--project=webkit"], browser);
console.log("Test discovery verified.");
