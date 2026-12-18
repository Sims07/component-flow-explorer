import { expect, test } from "@playwright/test";
import { lineageMatrix } from "../fixtures/lineage";
import { ssaWorkbookBytes } from "../fixtures/ssa-workbook";

test("joins SSA to its composition, follows CL usages and modules, and restores the third source separately", async ({
  page,
}) => {
  await page.goto("/");
  const scope = page.getByLabel("Périmètre");
  const technical = page.locator("#file");
  const ssa = page.locator("#ssa-file");
  const lineage = page.locator("#lineage-file");
  await expect(technical).toBeEnabled();
  await technical.setInputFiles({
    name: "technique-fictif.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Nom;Appelant;Appelé\nÉchange fictif;CL Partagé;CO--Socle"),
  });
  await expect(page.locator("#technical-source-label")).toHaveText("technique-fictif.csv");
  await expect(ssa).toBeEnabled();
  await ssa.setInputFiles({
    name: "ssa-fictif.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Nom;Émetteur;Code SSA Émetteur;Patrimoine Émetteur;Récepteur;Patrimoine Récepteur\nConsultation;Atlas;ANCIEN-CODE;Dossiers;Boréal;Archives",
    ),
  });
  await expect(scope).toHaveValue("ssa");
  await expect(lineage).toBeEnabled();
  await lineage.setInputFiles({
    name: "référentiel-fictif.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: Buffer.from(ssaWorkbookBytes({ name: "Composition", rows: lineageMatrix })),
  });
  await expect(scope).toHaveValue("lineage");
  await expect(page.locator("#source-count")).toHaveText("(3)");
  const app = page.locator("#lineage-app");
  const search = app.getByRole("searchbox", { name: "Rechercher dans la liste" });
  await search.fill("DOSSIERS   atlas");
  await expect(app.getByRole("combobox", { name: "Sous-système applicatif" }).locator("option")).toHaveText([
    "SSA--Atlas · Dossiers",
  ]);
  await expect(app.getByText("CO--Socle · 1 CL", { exact: true })).toBeVisible();
  await search.clear();
  await app.getByLabel("Afficher les échanges SSA").check();
  await expect(app.getByText("Atlas → Boréal")).toBeVisible();
  await app.getByLabel("Afficher les échanges SSA").uncheck();
  await app.getByRole("button", { name: "CL · CL Partagé", exact: true }).click();
  await app.getByRole("button", { name: "Voir les usages" }).click();
  await expect(app.getByText("2 rattachements")).toBeVisible();
  await expect(app.getByText("CO--Réception")).toBeVisible();
  await app.getByRole("button", { name: "Modules de diffusion", exact: true }).click();
  await expect(app.getByText("2026-02-01 · 1 CL")).toBeVisible();
  await expect(app.getByText("2026-03-01 · 1 CL")).toBeVisible();

  await scope.selectOption("ssa");
  const macro = page.locator("#ssa-app");
  await page.locator("#analyse-space").click();
  await macro.getByRole("button", { name: "Cycles et métriques", exact: true }).click();
  await macro.getByRole("button", { name: "Atlas (ANCIEN-CODE)", exact: true }).click();
  const inspector = macro.getByRole("complementary", { name: "Inspecteur SSA" });
  await inspector.getByRole("button", { name: "Voir sa composition" }).click();
  await expect(scope).toHaveValue("lineage");
  await expect(app.getByRole("heading", { name: "SSA--Atlas · Dossiers", exact: true })).toBeVisible();
  await page.locator("#journey-back").click();
  await expect(scope).toHaveValue("ssa");
  await expect(inspector.getByRole("heading", { name: "Atlas (ANCIEN-CODE)" })).toBeVisible();
  await page.goForward();
  await expect(app.getByRole("heading", { name: "SSA--Atlas · Dossiers", exact: true })).toBeVisible();
  await app.getByLabel("Masquer les CL dépréciés").check();
  await expect(app.getByText("CO non renseigné", { exact: false })).toHaveCount(0);
  await scope.selectOption("ssa");
  await page.locator("#analyse-space").click();
  await macro.getByRole("button", { name: "Cycles et métriques", exact: true }).click();
  await macro.getByRole("button", { name: "Boréal", exact: true }).click();
  await inspector.getByRole("button", { name: "Voir sa composition" }).click();
  await expect(app.getByRole("heading", { name: "SSA--Boréal · Archives", exact: true })).toBeVisible();

  await scope.selectOption("technical");
  const tech = page.locator("#technical-app");
  await page.locator("#analyse-space").click();
  await tech.getByRole("button", { name: "Cycles et métriques", exact: true }).click();
  await tech.getByRole("button", { name: "CL Partagé", exact: true }).click();
  await tech.getByRole("button", { name: "Voir les usages du CL" }).click();
  await expect(app.getByText("2 rattachements")).toBeVisible();

  await scope.selectOption("technical");
  await page.locator("#analyse-space").click();
  await tech.getByRole("button", { name: "Cycles et métriques", exact: true }).click();
  await tech.getByRole("button", { name: "CO--Socle", exact: true }).click();
  await tech.getByRole("button", { name: "Voir la composition du CO" }).click();
  await expect(app.getByRole("heading", { name: "SSA--Atlas · Dossiers", exact: true })).toBeVisible();
  await expect(app.getByRole("button", { name: "CO · CO--Socle · 1 CL" })).toHaveAttribute("aria-pressed", "true");

  await page.reload();
  await expect(page.locator("#source-count")).toHaveText("(3)");
  await scope.selectOption("lineage");
  await expect(app.getByText("CO--Socle · 1 CL", { exact: true })).toBeVisible();
  await expect(lineage).toBeEnabled();
  await lineage.setInputFiles({
    name: "mauvaise-source.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Nom;Émetteur;Récepteur\nFlux;Atlas;Boréal"),
  });
  await expect(page.locator("#lineage-source-status")).toContainText("Jeu précédent conservé");
  await expect(app.getByText("CO--Socle · 1 CL", { exact: true })).toBeVisible();
  await page.locator("#sources-trigger").click();
  await page.getByText("Copies locales et démonstration", { exact: true }).click();
  await page.getByRole("button", { name: "Effacer le référentiel mémorisé" }).click();
  await expect(page.locator("#lineage-source-status")).toContainText("Copie locale du référentiel effacée");
  await page.reload();
  await expect(page.locator("#source-count")).toHaveText("(2)");
  await scope.selectOption("lineage");
  await app.getByRole("button", { name: "Ouvrir Sources" }).click();
  await expect(page.locator("#sources")).toHaveJSProperty("open", true);
});

test("uses the read-only composition and explicitly brings the SSA into Composer once", async ({ page }) => {
  await page.goto("/");
  const source = page.locator("#lineage-file");
  await expect(source).toBeEnabled();
  await source.setInputFiles({
    name: "référentiel-fictif.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: Buffer.from(ssaWorkbookBytes({ name: "Composition", rows: lineageMatrix })),
  });
  const app = page.locator("#lineage-app");
  const diagram = app.getByRole("region", { name: "Schéma de composition SSA" });
  await expect(diagram).toBeVisible();
  const inspector = app.getByRole("complementary", { name: "Inspecteur de composition" });
  await diagram.getByRole("button", { name: "CL · CL Partagé", exact: true }).click();
  await expect(inspector.getByRole("heading", { name: "Détails · CL Partagé", exact: true })).toBeVisible();
  await diagram.getByRole("button", { name: "Augmenter le zoom" }).click();
  await expect(diagram.getByText("110 %", { exact: true })).toBeVisible();
  await app.getByRole("button", { name: "Arborescence", exact: true }).click();
  await expect(app.locator("summary").getByText("CO--Socle · 1 CL", { exact: true })).toBeVisible();
  await app.getByRole("button", { name: "Schéma", exact: true }).click();
  const studio = page.getByRole("main", { name: "Atelier de schémas" });
  for (let i = 0; i < 2; i++) {
    await app.getByRole("button", { name: "Ajouter au Composer", exact: true }).click();
    await expect(studio).toBeVisible();
    await expect(studio.locator("article.studio-ssa")).toHaveCount(1);
    await expect(studio.locator("article.studio-ssa")).toContainText("Atlas");
    await page.locator("#explore-space").click();
    await expect(diagram).toBeVisible();
  }
  await expect(diagram.getByText("110 %", { exact: true })).toBeVisible();
  await expect(inspector.getByRole("heading", { name: "Détails · CL Partagé", exact: true })).toBeVisible();
});
