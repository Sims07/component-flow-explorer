import { expect, test } from "@playwright/test";

test("the Carnet overview centers statistics and gives the architecture map the first column", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto("/");
  await expect(page.locator("#file")).toBeEnabled();
  await page.locator("#file").setInputFiles({
    name: "portail-fictif.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      [
        "Nom;Appelant;Appelé",
        "Consulte;Client;Portail - Front",
        "Transmet;Portail - Front;Portail - BFF",
        "Recherche;Portail - BFF;Dossiers - API",
        "Stocke;Dossiers - API;Dossiers - BDD",
      ].join("\n"),
    ),
  });
  const stats = page.locator("#summary");
  await expect(stats).toContainText("5 composants");
  await page.getByRole("button", { name: "Architecture", exact: true }).click();
  await expect(stats.locator(":scope > div")).toHaveText(["5 composants", "4 flux", "5 couches"]);
  await expect(stats.locator("strong").first()).toHaveCSS("text-align", "center");
  const scope = page.getByRole("combobox", { name: "Périmètre", exact: true });
  const statsBox = (await stats.boundingBox())!;
  const scopeBox = (await scope.boundingBox())!;
  expect(statsBox.x).toBeGreaterThan(scopeBox.x + scopeBox.width);
  expect(Math.abs(statsBox.y + statsBox.height / 2 - scopeBox.y - scopeBox.height / 2)).toBeLessThan(12);
  await expect(page.getByRole("heading", { name: "Carte des flux" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Architecture par couches" })).toHaveCount(0);
  const map = page.locator("#graph");
  const lanes = map.locator(".architecture-lane");
  await expect(lanes).toHaveText(["Acteurs", "Front", "BFF", "Services et intégration", "Données et événements"]);
  const filters = page.getByRole("group", { name: "Types affichés" });
  const inspector = page.getByRole("complementary", { name: "Inspecteur" });
  expect((await filters.boundingBox())!.x).toBeGreaterThan((await map.boundingBox())!.x);
  expect((await inspector.boundingBox())!.y).toBeLessThan((await filters.boundingBox())!.y);
  await expect(page.locator("#search-panel")).toBeHidden();
  await page.getByRole("button", { name: "Filtres", exact: true }).click();
  await expect(page.locator("#search-panel")).toBeVisible();
  await filters.getByRole("checkbox", { name: "Bases de données (1)", exact: true }).uncheck();
  await expect(stats).toContainText("4 couches");
  await expect(lanes).toHaveCount(4);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(stats).toBeVisible();
  await expect(filters).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});
