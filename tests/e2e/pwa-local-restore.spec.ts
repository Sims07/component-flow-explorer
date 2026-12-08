import { expect, test } from "@playwright/test";
import { startPwaPreview } from "../fixtures/pwa-preview";

test("the project PWA restores a local import offline without caching business contents", async ({ page }) => {
  const preview = await startPwaPreview();
  try {
    await page.goto(preview.appUrl);
    await expect
      .poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.active?.state ?? ""))
      .toBe("activated");
    await expect(page.locator("#file")).toBeEnabled();
    const filename = "graphe-fictif.csv";
    const tag = "JetonFictifSansReseau";
    await page.locator("#file").setInputFiles({
      name: filename,
      mimeType: "text/csv",
      buffer: Buffer.from(["Nom;Appelant;Appelé", "Exchange unique;Gestionnaire;Portail - " + tag].join("\n")),
    });
    await expect(page.locator("#clear-last-import")).not.toHaveAttribute("hidden", "");
    await expect(page.locator("#clear-last-import")).toBeEnabled();
    await expect(page.locator("#summary")).toContainText("2 composants");
    await expect(page.locator("#summary")).toContainText("1 flux");
    const cacheLeak = await page.evaluate(async (token) => {
      for (const name of await caches.keys()) {
        const cache = await caches.open(name);
        for (const key of await cache.keys()) {
          if (key.url.includes(token)) return true;
          if (!/\.(?:png|ico|webp)(?:\?|$)/i.test(key.url)) {
            const response = await cache.match(key);
            if ((await response?.text())?.includes(token)) return true;
          }
        }
      }
      return false;
    }, tag);
    expect(cacheLeak).toBe(false);

    preview.setAppOffline(true);
    await page.reload();
    expect(await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL)).toBe(
      preview.appUrl + "flow-explorer-sw.js",
    );
    await expect(page.locator("#status")).toContainText(filename);
    await expect(page.locator("#summary")).toContainText("2 composants");
    await expect(page.locator("#summary")).toContainText("1 flux");
    await page.getByRole("button", { name: "Flux détaillés" }).click();
    await expect(page.locator("#table")).toContainText(tag);
  } finally {
    await preview.close();
  }
});
