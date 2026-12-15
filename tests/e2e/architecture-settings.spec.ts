import { expect, test } from "@playwright/test";

test("previews, prioritizes, applies and remembers architecture rules without affecting the classic map", async ({
  page,
}) => {
  await page.goto("/");
  const file = page.locator("#file");
  await expect(file).toBeEnabled();
  await file.setInputFiles({
    name: "placement-fictif.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Nom;Appelant;Nom technique Appelant;Appelé;Nom technique Appelé\nConsulter;Régie - BFF;regie-bff;Régie - BDD;regie-bdd",
    ),
  });
  const stats = page.locator("#summary");
  await expect(stats).toContainText("2 composants");
  const architecture = page.getByRole("button", { name: "Architecture", exact: true });
  const settings = page.getByRole("button", { name: "Paramétrage", exact: true });
  const boundary = page.locator('#graph .architecture-zone[data-zone="boundary"]');
  const external = page.locator('#graph .architecture-zone[data-zone="external"]');
  await architecture.click();
  await settings.click();
  const dialog = page.getByRole("dialog", { name: "Paramétrage de l’architecture" });
  await expect(dialog).toBeVisible();
  const add = dialog.getByRole("button", { name: "Ajouter une règle" });
  const first = dialog.getByRole("group", { name: "Règle 1" });
  const second = dialog.getByRole("group", { name: "Règle 2" });
  await add.click();
  await first.getByLabel("Le nom contient").fill("BFF");
  await first.getByLabel("Ligne").selectOption({ label: "BFF" });
  await first.getByLabel("Colonne").selectOption({ label: "Frontière" });
  await expect(first).toContainText("1 composant concerné : Régie - BFF");
  await add.click();
  await second.getByLabel("Le nom contient").fill("regie-bff");
  await second.getByLabel("Ligne").selectOption({ label: "Acteurs" });
  await second.getByLabel("Colonne").selectOption({ label: "Hors SI" });
  await expect(second).toContainText("0 composants concernés");
  await second.getByRole("button", { name: "Monter" }).click();
  await expect(first.getByLabel("Le nom contient")).toHaveValue("regie-bff");
  await expect(second).toContainText("0 composants concernés");
  await dialog.getByRole("button", { name: "Appliquer", exact: true }).click();
  await expect(external).toHaveCount(1);
  await expect(boundary).toHaveCount(0);
  await expect(page.locator("#graph .architecture-lane")).toHaveText(["Acteurs", "Données"]);
  await expect(stats).toContainText("1 flux");
  await page.getByRole("button", { name: "Cartographie", exact: true }).click();
  await expect(settings).toBeHidden();
  await expect(external).toBeHidden();
  await page.reload();
  await expect(stats).toContainText("2 composants");
  await architecture.click();
  await expect(external).toHaveCount(1);
  await settings.click();
  await expect(first.getByLabel("Le nom contient")).toHaveValue("regie-bff");
  const reset = dialog.getByRole("button", { name: "Rétablir la disposition par défaut" });
  await reset.click();
  await dialog.getByRole("button", { name: "Annuler" }).click();
  await expect(external).toHaveCount(1);
  await settings.click();
  await reset.click();
  await dialog.getByRole("button", { name: "Appliquer", exact: true }).click();
  await expect(external).toHaveCount(0);
  await expect(page.locator("#graph .architecture-lane")).toHaveText(["BFF", "Données"]);
});
