import { expect, test } from "@playwright/test";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { startPwaPreview } from "../fixtures/pwa-preview";

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

async function releaseVariant(label: string) {
  const [html, worker] = await Promise.all([
    readFile("dist/index.html", "utf8"),
    readFile("dist/flow-explorer-sw.js", "utf8"),
  ]);
  const next = html.replace(/(name="component-flow-explorer-version" content=")[^"]+/, "$1" + label);
  if (next === html) throw new Error("Missing build version marker.");
  const newWorker = worker
    .replace(/(const revision = ")[a-f0-9]{64}/, "$1" + sha256(next + worker))
    .replace(/(const shellHash = ")[a-f0-9]{64}/, "$1" + sha256(next));
  return { html: next, worker: newWorker };
}

test("checks and explicitly installs a new PWA version without dropping an import or reloading other windows", async ({
  page,
  context,
}) => {
  const preview = await startPwaPreview();
  try {
    await page.goto(preview.appUrl);
    const version = page.locator("#app-version");
    const command = page.locator("#app-update");
    const feedback = page.locator("#app-update-status");
    await expect(version).toHaveText(/^Version \d+\.\d+\.\d+\+(?:local\.)?[a-f0-9]{7}$/);
    const original = await version.textContent();
    await expect
      .poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.active?.state))
      .toBe("activated");
    await page.reload();
    await expect
      .poll(() => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL))
      .toBe(preview.appUrl + "flow-explorer-sw.js");

    await page.locator("#version-trigger").click();
    await command.click();
    await expect(feedback).toBeVisible();
    await expect(feedback).toHaveText("L’application est à jour.");
    await page.keyboard.press("Escape");
    await expect(feedback).toBeHidden();
    await expect(version).toHaveText(original!);

    const input = page.locator("#file");
    await expect(input).toBeEnabled();
    await input.setInputFiles({
      name: "avant-mise-a-jour.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("Nom;Appelant;Appelé\nFlux fictif;Service Source;Service Cible"),
    });
    await expect(page.locator("#clear-last-import")).not.toHaveAttribute("hidden", "");
    await expect(page.locator("#clear-last-import")).toBeEnabled();
    await expect(page.locator("#ssa-file")).toBeEnabled();
    await page.locator("#ssa-file").setInputFiles({
      name: "avant-mise-a-jour-ssa.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        "Nom;Emetteur;Code SSA Emetteur;Récepteur;Code SSA Récepteur\nFlux fictif;SSA Source;01;SSA Cible;02",
      ),
    });
    await expect(page.locator("#ssa-clear")).not.toHaveAttribute("hidden", "");
    await expect(page.locator("#ssa-clear")).toBeEnabled();

    const observer = await context.newPage();
    await observer.goto(preview.appUrl);
    await expect(observer.locator("#app-version")).toHaveText(original!);
    await observer.evaluate(() => {
      document.body.dataset.updateObserver = "not-reloaded";
    });

    const nextVersion = "1.2.3+f1c71f7";
    const next = await releaseVariant(nextVersion);
    preview.serveRelease(next.html, next.worker);
    await page.locator("#version-trigger").click();
    await command.click();
    await expect(command).toHaveText("Installer la mise à jour");
    await expect(feedback).toHaveText("Une mise à jour est disponible.");
    await expect(version).toHaveText(original!);
    await expect(page.locator("#summary")).toContainText("1 flux");
    await expect(observer.locator("body")).toHaveAttribute("data-update-observer", "not-reloaded");

    await command.click();
    await expect(version).toHaveText("Version " + nextVersion);
    await expect(page.locator("#status")).toContainText("avant-mise-a-jour.csv");
    await expect(page.locator("#ssa-source-label")).toHaveText("avant-mise-a-jour-ssa.csv");
    await expect(page.locator("#summary")).toContainText("1 flux");
    await expect(observer.locator("#app-version")).toHaveText(original!);
    await expect(observer.locator("body")).toHaveAttribute("data-update-observer", "not-reloaded");
    await expect(observer.locator("#app-update")).toHaveText("Recharger pour terminer");
    await expect(observer.locator("#version-trigger")).toContainText("Action disponible");
  } finally {
    await preview.close();
  }
});
