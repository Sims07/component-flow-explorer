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

test("inserts rows and columns where selected, keeps old rules and saves the extended grid", async ({ page }) => {
  // Seed the last release's persisted format before loading this release.
  await page.addInitScript(() => {
    localStorage.setItem(
      "component-flow-explorer:/:architecture-rules:v1",
      JSON.stringify([{ text: "BFF", row: 2, column: "internal" }]),
    );
  });
  await page.goto("/");
  const file = page.locator("#file");
  await expect(file).toBeEnabled();
  await file.setInputFiles({
    name: "axes-fictifs.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Nom;Appelant;Appelé\nConsulter;Régie - BFF;Régie - BDD"),
  });
  await expect(page.locator("#summary")).toContainText("2 composants");
  const architecture = page.getByRole("button", { name: "Architecture", exact: true });
  const settings = page.getByRole("button", { name: "Paramétrage", exact: true });
  await architecture.click();
  await settings.click();
  const dialog = page.getByRole("dialog", { name: "Paramétrage de l’architecture" });
  const rule = dialog.getByRole("group", { name: "Règle 1" });
  await expect(rule.getByLabel("Le nom contient")).toHaveValue("BFF");
  await dialog.getByRole("button", { name: "Lignes et colonnes", exact: true }).click();
  await dialog.getByLabel("Nom de la ligne").fill("Partenaires");
  await dialog.getByLabel("Insérer la ligne").selectOption({ label: "Après BFF" });
  await dialog.getByRole("button", { name: "Ajouter une ligne" }).click();
  const narrowRows = dialog.getByRole("button", { name: "Lignes", exact: true });
  const narrowColumns = dialog.getByRole("button", { name: "Colonnes", exact: true });
  if (await narrowColumns.isVisible()) await narrowColumns.click();
  await dialog.getByLabel("Nom de la colonne").fill("Intégrations");
  await dialog.getByLabel("Insérer la colonne").selectOption({ label: "Au début" });
  await dialog.getByRole("button", { name: "Ajouter une colonne" }).click();
  await dialog.getByRole("button", { name: "Règles de placement", exact: true }).click();
  await rule.locator("summary").click();
  await rule.getByLabel("Ligne").selectOption({ label: "Partenaires" });
  await rule.getByLabel("Colonne").selectOption({ label: "Intégrations" });
  await dialog.getByRole("button", { name: "Lignes et colonnes", exact: true }).click();
  if (await narrowRows.isVisible()) await narrowRows.click();
  await dialog.getByRole("button", { name: "Retirer Partenaires" }).click();
  await expect(dialog.getByRole("alert")).toContainText("utilisé dans une règle");
  const apply = dialog.getByRole("button", { name: "Appliquer", exact: true });
  await expect(apply).toHaveClass("ds-primary");
  await apply.click();
  await expect(page.locator("#graph .architecture-zone").first()).toHaveText("Intégrations");
  await expect(page.locator("#graph .architecture-lane")).toHaveText(["Partenaires", "Données"]);
  await page.reload();
  await expect(page.locator("#summary")).toContainText("2 composants");
  await architecture.click();
  await settings.click();
  await expect(rule.getByLabel("Ligne")).toHaveValue("8");
  await expect(rule.getByLabel("Colonne")).toHaveValue("custom-1");
  await dialog.getByRole("button", { name: "Lignes et colonnes", exact: true }).click();
  await dialog.getByLabel("Position de Partenaires").selectOption({ label: "Après Données" });
  await apply.click();
  await expect(page.locator("#graph .architecture-lane")).toHaveText(["Données", "Partenaires"]);

  await settings.click();
  await dialog.getByRole("button", { name: "Lignes et colonnes", exact: true }).click();
  await dialog.getByRole("button", { name: "Renommer Données", exact: true }).click();
  await dialog.getByRole("textbox", { name: "Nouveau nom", exact: true }).fill("Stockage");
  await dialog.getByRole("button", { name: "Valider le nom" }).click();
  await dialog.getByLabel("Position de Stockage").selectOption({ label: "Après Partenaires" });
  if (await narrowColumns.isVisible()) await narrowColumns.click();
  await dialog.getByRole("button", { name: "Renommer Cœur du SI", exact: true }).click();
  await dialog.getByRole("textbox", { name: "Nouveau nom", exact: true }).fill("Services internes");
  await dialog.getByRole("button", { name: "Valider le nom" }).click();
  await dialog.getByLabel("Position de Services internes").selectOption({ label: "Au début" });
  await apply.click();
  await expect(page.locator("#graph .architecture-lane")).toHaveText(["Partenaires", "Stockage"]);
  await expect(page.locator("#graph .architecture-zone").first()).toHaveText("Services internes");
});

test("keeps the add action visible while scrolling a compact list, and opens only the new rule", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      "component-flow-explorer:/:architecture-rules:v1",
      JSON.stringify(
        Array.from({ length: 25 }, (_, index) => ({ text: "Exemple " + index, row: 4, column: "internal" })),
      ),
    );
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Architecture", exact: true }).click();
  await page.getByRole("button", { name: "Paramétrage", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Paramétrage de l’architecture" });
  const add = dialog.getByRole("button", { name: "Ajouter une règle", exact: true });
  const before = await add.boundingBox();
  const scroll = dialog.locator(".architecture-settings-body");
  await scroll.evaluate((pane) => {
    pane.scrollTop = pane.scrollHeight;
  });
  expect(await scroll.evaluate((pane) => pane.scrollTop)).toBeGreaterThan(0);
  expect(await add.boundingBox()).toEqual(before);
  await expect(dialog.locator(".architecture-rule-card details[open]")).toHaveCount(0);
  await add.click();
  const newRule = dialog.getByRole("group", { name: "Règle 26", exact: true });
  await expect(newRule.getByLabel("Le nom contient")).toBeFocused();
  await newRule.getByLabel("Le nom contient").fill("Nouveau");
  await expect(newRule.locator("summary")).toContainText("Nouveau");
  const second = dialog.getByRole("group", { name: "Règle 2", exact: true });
  await second.locator("summary").click();
  await expect(dialog.locator(".architecture-rule-card details[open]")).toHaveCount(1);
  await expect(newRule.getByLabel("Le nom contient")).toBeHidden();
  await expect(second.getByLabel("Le nom contient")).toBeVisible();
  expect(await add.boundingBox()).toEqual(before);
});
