import { expect, test } from "@playwright/test";

test("filters Architecture by component name independently from Cartographie and combines with types", async ({
  page,
}) => {
  await page.goto("/");
  const file = page.locator("#file");
  await expect(file).toBeEnabled();
  await file.setInputFiles({
    name: "recherche-fictive.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      [
        "Nom;Appelant;Nom technique Appelant;Appelé;Nom technique Appelé",
        "Envoyer;Régie - API;regie-api;Régie - BDD;data-r42",
        "Mot distinctif du flux;Régie - API;regie-api;Portail - Front;portail-front",
      ].join("\n"),
    ),
  });
  const stats = page.locator("#summary");
  await expect(stats).toContainText("3 composants");
  const architecture = page.getByRole("button", { name: "Architecture", exact: true });
  await architecture.click();
  const search = page.getByRole("searchbox", { name: "Nom du composant" });
  await search.fill("REGIE");
  await expect(stats).toContainText("2 composants");
  await expect(stats).toContainText("1 flux");
  const database = page.getByRole("checkbox", { name: "Bases de données (1)", exact: true });
  await database.uncheck();
  await expect(stats).toContainText("1 composant");
  await expect(stats).toContainText("0 flux");
  await database.check();
  await search.fill("data-r42   REGIE   bdd");
  await expect(stats).toContainText("1 composant");
  await expect(stats).toContainText("0 flux");
  await search.fill("Mot distinctif du flux");
  await expect(page.getByText("Aucun composant ne correspond aux filtres.")).toBeVisible();
  await page.getByRole("button", { name: "Cartographie", exact: true }).click();
  await expect(search).toBeHidden();
  await expect(stats).toContainText("3 composants");
  await architecture.click();
  await expect(search).toHaveValue("Mot distinctif du flux");
  await search.clear();
  await expect(stats).toContainText("3 composants");
});

test("hides only archive-marked components when the optional filter is checked", async ({ page }) => {
  await page.goto("/");
  const file = page.locator("#file");
  await expect(file).toBeEnabled();
  await file.setInputFiles({
    name: "archives-fictives.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      [
        "Nom;Appelant;Appelé",
        "Ancien;Régie - API [ARCHIVÉ];Régie - Archives",
        "Actuel;Régie - API;Régie - Archives",
      ].join("\n"),
    ),
  });
  const stats = page.locator("#summary");
  await expect(stats).toContainText("3 composants");
  await page.getByRole("button", { name: "Architecture", exact: true }).click();
  const checkbox = page.getByRole("checkbox", { name: "Masquer les composants archivés" });
  await expect(checkbox).not.toBeChecked();
  const search = page.getByRole("searchbox", { name: "Nom du composant" });
  await search.fill("régie");
  await checkbox.check();
  await expect(stats).toContainText("2 composants");
  await expect(stats).toContainText("1 flux");
  await page.getByRole("button", { name: "Cartographie", exact: true }).click();
  await expect(checkbox).toBeHidden();
  await expect(stats).toContainText("3 composants");
  await page.getByRole("button", { name: "Architecture", exact: true }).click();
  await expect(checkbox).toBeChecked();
  await checkbox.uncheck();
  await expect(stats).toContainText("3 composants");
});

test("makes the shared Cartographie search explicit and editable in Architecture", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const search = page.locator("#search");
  const stats = page.locator("#summary");
  await search.fill("portail   REST");
  await expect(stats).toContainText("2 flux");
  await page.getByRole("button", { name: "Architecture", exact: true }).click();
  const active = page.getByRole("group", { name: "Recherche commune active" });
  await expect(active).toContainText("Recherche commune : portail REST");
  await expect(search).toBeHidden();
  await expect(stats).toContainText("3 composants");
  await active.getByRole("button", { name: "Recherche commune : portail REST" }).click();
  await expect(search).toBeFocused();
  await search.fill("SFTP ARCHIVAGE");
  await expect(stats).toContainText("1 flux");
  await expect(active).toContainText("Recherche commune : SFTP ARCHIVAGE");
  await page.getByRole("searchbox", { name: "Nom du composant", exact: true }).fill("dossiers");
  await active.getByRole("button", { name: "Effacer la recherche commune" }).click();
  await expect(active).toBeHidden();
  await expect(search).toHaveValue("");
  await expect(page.getByRole("searchbox", { name: "Nom du composant", exact: true })).toHaveValue("dossiers");
  await expect(stats).toContainText("1 composant");
  await page.getByRole("button", { name: "Cartographie", exact: true }).click();
  await expect(search).toHaveValue("");
  await expect(stats).toContainText("5 composants");
});
