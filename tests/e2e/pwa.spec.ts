import { expect, test } from "@playwright/test";
import { startPwaPreview } from "../fixtures/pwa-preview";

test("isolates the installable app shell at the Pages path and reloads offline", async ({ page, request }) => {
  const preview = await startPwaPreview();
  try {
    await page.goto(preview.origin + "/neighbor/");
    const scopePrefix = "component-flow-explorer:app-shell:" + encodeURIComponent(preview.appUrl) + ":";
    const otherScopePrefix =
      "component-flow-explorer:app-shell:" + encodeURIComponent(preview.origin + "/elsewhere/") + ":";
    await page.evaluate(
      async ({ scopePrefix, otherScopePrefix }) => {
        await navigator.serviceWorker.register("/other-sw.js", { scope: "/" });
        await navigator.serviceWorker.register("./other-sw.js", { scope: "./" });
        await Promise.all([
          caches.open("neighbor-offline-v1"),
          caches.open(otherScopePrefix + "v1"),
          caches.open(scopePrefix + "obsolete"),
        ]);
      },
      { scopePrefix, otherScopePrefix },
    );
    await page.goto(preview.appUrl);
    await expect(page.getByRole("heading", { name: "Component Flow Explorer" })).toBeVisible();

    const href = await page.locator('link[rel="manifest"]').getAttribute("href");
    const manifestUrl = new URL(href ?? "", preview.appUrl);
    expect(manifestUrl.href).toBe(preview.appUrl + "manifest.webmanifest");
    const result = await request.get(manifestUrl.href);
    expect(result.ok()).toBe(true);
    const manifest = (await result.json()) as {
      id: string;
      start_url: string;
      scope: string;
      display: string;
      icons: { src: string; sizes: string }[];
    };
    const start = new URL(manifest.start_url, manifestUrl);
    expect(start.href).toBe(preview.appUrl);
    expect(new URL(manifest.scope, manifestUrl).href).toBe(preview.appUrl);
    expect(new URL(manifest.id, start.origin).href).toBe(preview.appUrl);
    expect(new URL(manifest.id, start.origin).pathname).not.toBe("/");
    expect(manifest.display).toBe("standalone");
    expect(manifest.icons.map((icon) => icon.sizes)).toEqual(["192x192", "512x512"]);
    for (const icon of manifest.icons) {
      const expected = Number(icon.sizes.split("x")[0]);
      const url = new URL(icon.src, manifestUrl);
      expect(url.href.startsWith(preview.appUrl)).toBe(true);
      const response = await request.get(url.href);
      expect(response.ok()).toBe(true);
      const png = await response.body();
      expect(png.toString("ascii", 12, 16)).toBe("IHDR");
      expect(png.readUInt32BE(16)).toBe(expected);
      expect(png.readUInt32BE(20)).toBe(expected);
    }

    await expect
      .poll(() =>
        page.evaluate(async (scope) => {
          const registration = await navigator.serviceWorker.getRegistration(scope);
          return [registration?.scope, registration?.active?.state, registration?.active?.scriptURL];
        }, preview.appUrl),
      )
      .toEqual([preview.appUrl, "activated", preview.appUrl + "flow-explorer-sw.js"]);
    const state = await page.evaluate(async (scopePrefix) => {
      const registrations = await navigator.serviceWorker.getRegistrations();
      const names = await caches.keys();
      const ours = names.filter((name) => name.startsWith(scopePrefix));
      const resources =
        ours.length === 1 ? (await (await caches.open(ours[0]!)).keys()).map((key) => key.url).sort() : [];
      return {
        names,
        namespaced: ours,
        resources,
        scopes: registrations.map((registration) => registration.scope).sort(),
      };
    }, scopePrefix);
    expect(state.names).toEqual(expect.arrayContaining(["neighbor-offline-v1", otherScopePrefix + "v1"]));
    expect(state.names).not.toContain(scopePrefix + "obsolete");
    expect(state.namespaced).toHaveLength(1);
    expect(state.scopes).toEqual([preview.origin + "/", preview.appUrl, preview.origin + "/neighbor/"].sort());
    expect(state.resources).toEqual(
      ["index.html", "manifest.webmanifest", "flow-explorer-icon.svg", "flow-explorer-192.png", "flow-explorer-512.png"]
        .map((resource) => preview.appUrl + resource)
        .sort(),
    );

    preview.setAppOffline(true);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Component Flow Explorer" })).toBeVisible();
    await expect(page.locator("#summary")).toContainText("5 flux");
    await page.locator("#analyse-space").click();
    await page.getByRole("button", { name: "Matrice DSM" }).click();
    await expect(page.locator("#table")).toBeVisible();
    expect(await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL)).toBe(
      preview.appUrl + "flow-explorer-sw.js",
    );
    await page.goto(preview.origin + "/neighbor/");
    expect(await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL)).toBe(
      preview.origin + "/neighbor/other-sw.js",
    );
  } finally {
    await preview.close();
  }
});

test("does not replace a different worker already registered at the same scope", async ({ page }) => {
  const preview = await startPwaPreview();
  try {
    await page.goto(preview.appUrl + "other.html");
    await page.evaluate(async () => {
      await navigator.serviceWorker.register("./other-sw.js", { scope: "./" });
      await navigator.serviceWorker.ready;
    });
    await page.goto(preview.appUrl);
    await expect(page.getByRole("heading", { name: "Component Flow Explorer" })).toBeVisible();
    expect(
      await page.evaluate(async () => {
        const registration = await navigator.serviceWorker.getRegistration();
        return [
          registration?.active?.scriptURL,
          registration?.waiting?.scriptURL ?? null,
          registration?.installing?.scriptURL ?? null,
        ];
      }),
    ).toEqual([preview.appUrl + "other-sw.js", null, null]);
  } finally {
    await preview.close();
  }
});
