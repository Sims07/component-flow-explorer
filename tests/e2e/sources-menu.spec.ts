import { expect, test } from "@playwright/test";

test("the compact mobile header exposes independent sources without expanding the header", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./");

  const header = page.locator("body > header");
  const sources = header.locator("#sources-trigger");
  const start = page.getByRole("button", { name: "Importer un fichier", exact: true });
  const panel = page.locator(".source-menu");
  const technical = page.getByRole("button", { name: "Importer Échanges techniques", exact: true });
  const ssa = page.getByRole("button", { name: "Importer Échanges applicatifs (SSA)", exact: true });

  await expect(start).toBeVisible();
  await expect(panel).toBeHidden();
  const closed = await header.boundingBox();
  expect(closed?.height).toBeLessThan(80);

  await start.click();
  await expect(panel).toBeVisible();
  expect((await header.boundingBox())?.height).toBe(closed?.height);
  const bounds = await panel.boundingBox();
  expect(bounds?.x).toBeGreaterThanOrEqual(0);
  expect((bounds?.x ?? 0) + (bounds?.width ?? 0)).toBeLessThanOrEqual(390);
  await expect(page.getByRole("button", { name: "Données fictives" })).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(sources).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(panel).toBeVisible();

  await technical.setInputFiles({
    name: "tech-fictif.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Nom;Appelant;Appelé\nFlux fictif;Front-X;API-Y\n"),
  });
  await expect(sources).toContainText("(1)");
  await expect(start).toBeHidden();
  await expect(page.getByRole("button", { name: "Remplacer Échanges techniques", exact: true })).toBeVisible();
  const missing = panel.getByText("Colonnes absentes du fichier affiché", { exact: true });
  await expect(page.locator("#missing-columns-list")).toBeHidden();
  await missing.click();
  await expect(page.locator("#missing-columns-list")).toBeVisible();
  await missing.click();
  await ssa.setInputFiles({
    name: "ssa-fictif.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Émetteur;Récepteur\nSSA Alpha;SSA Bêta\n"),
  });
  await expect(sources).toContainText("(2)");
  await expect(panel).toContainText("tech-fictif.csv");
  await expect(panel).toContainText("ssa-fictif.csv");
  await expect(page.locator("#clear-last-import")).not.toHaveAttribute("hidden", "");
  await expect(page.locator("#clear-last-import")).toBeEnabled();
  await expect(page.locator("#ssa-clear")).not.toHaveAttribute("hidden", "");
  await expect(page.locator("#ssa-clear")).toBeEnabled();

  await page.reload();
  await expect(sources).toContainText("(2)");
  await expect(panel).toBeHidden();
  expect((await header.boundingBox())?.height).toBe(closed?.height);
  await sources.click();
  await expect(panel).toContainText("tech-fictif.csv");
  await expect(panel).toContainText("ssa-fictif.csv");
  await header.getByRole("heading", { name: "Component Flow Explorer" }).click();
  await expect(panel).toBeHidden();
});
