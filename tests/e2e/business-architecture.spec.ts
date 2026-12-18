import { expect, test } from "@playwright/test";

const technicalRows = [
  "Flux vers Boréal;API Atlas;API Boréal",
  "Deuxième échange;API Atlas;API Boréal",
  "Retour de Boréal;API Boréal;API Atlas",
  "Lecture locale;API Atlas;BDD Atlas",
  "Donnée commune;API Atlas;CL partagé",
  "Flux externe;API Atlas;Ext_SI Miroir",
];
const lineageRows = [
  "API Atlas;CO--Lecture;SSA--Atlas;Dossiers",
  "BDD Atlas;CO--Stockage;Atlas;Dossiers",
  "API Boréal;CO--Archive;Boréal;Archives",
  "CL partagé;;Atlas;Dossiers",
  "CL partagé;;Boréal;Archives",
];

test("drills from patrimoines to SSA with directed exchange evidence and keeps the layered map", async ({ page }) => {
  await page.goto("/");
  const tech = page.locator("#technical-app");
  const scope = page.getByLabel("Périmètre");
  const imports = page.locator("#file");
  await expect(imports).toBeEnabled();
  await imports.setInputFiles({
    name: "flux-fictifs.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(["Nom;Appelant;Appelé", ...technicalRows].join("\n")),
  });
  await expect(page.locator("#technical-source-label")).toHaveText("flux-fictifs.csv");
  const lineage = page.locator("#lineage-file");
  await expect(lineage).toBeEnabled();
  await lineage.setInputFiles({
    name: "référentiel-fictif.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      ["Composant Logiciel;Nom court CO-- ou SSA--;Nom SSA--;Nom Patrimoine", ...lineageRows].join("\n"),
    ),
  });
  await expect(scope).toHaveValue("lineage");
  await scope.selectOption("technical");
  await tech.getByRole("button", { name: "Architecture", exact: true }).click();
  const business = tech.getByRole("region", { name: "Regrouper les composants" });
  const context = tech.getByRole("region", { name: "Contexte du regroupement" });
  const commands = tech.getByRole("region", { name: "Commandes de la carte d’architecture" });
  const inspector = tech.getByRole("complementary", { name: "Inspecteur", exact: true });
  await expect(context.getByRole("heading", { name: "Les patrimoines" })).toBeVisible();
  await expect(inspector.getByRole("button", { name: /Rattachements ambigus/ })).toBeVisible();
  await expect(inspector.getByRole("button", { name: /SI externes/ })).toBeVisible();
  await inspector.getByText("Échanges entre groupes", { exact: true }).click();
  await inspector.getByRole("button", { name: "Dossiers → Archives · 2 flux" }).click();
  await expect(inspector.getByRole("button", { name: "Flux vers Boréal" })).toBeVisible();
  await expect(inspector.getByRole("button", { name: "Retour de Boréal" })).toHaveCount(0);
  await inspector.getByRole("button", { name: "Flux vers Boréal" }).click();
  await expect(inspector.getByRole("heading", { name: "Flux vers Boréal" })).toBeVisible();
  await inspector.getByRole("button", { name: "Retour au regroupement" }).click();
  await inspector.getByRole("button", { name: "Dossiers · 2 composants" }).click();
  await inspector.getByRole("button", { name: "Explorer les SSA" }).click();
  await expect(context.getByRole("heading", { name: "Les SSA de Dossiers" })).toBeVisible();
  await inspector.getByRole("button", { name: "Atlas · 2 composants" }).click();
  await inspector.getByRole("button", { name: "Voir les composants" }).click();
  await expect(context.getByRole("heading", { name: "Atlas", exact: true })).toBeVisible();
  await expect(context.getByRole("status")).toContainText("2 sur 2 composants affichés");
  await expect(tech.locator(".architecture-zone[data-zone=external]")).toBeAttached();
  await commands.getByRole("searchbox", { name: "Rechercher un composant" }).fill("BOREAL    api");
  await commands.getByRole("button", { name: "API Boréal · Boréal" }).click();
  await expect(inspector.getByRole("heading", { name: "API Boréal", exact: true })).toBeVisible();
  await expect(context.getByRole("status")).toContainText("1 sur 1 composant");
  await inspector.getByRole("button", { name: "Voir la composition du SSA" }).click();
  await expect(scope).toHaveValue("lineage");
  await expect(
    page.locator("#lineage-app").getByRole("heading", { name: "Boréal · Archives", exact: true }),
  ).toBeVisible();
  await scope.selectOption("technical");
  await business.getByRole("button", { name: "Aucun", exact: true }).click();
  await expect(business.getByRole("button", { name: "Aucun", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(commands.getByRole("searchbox", { name: "Rechercher un composant", exact: true })).toBeHidden();
  await expect(commands.getByRole("searchbox", { name: "Nom du composant" })).toBeVisible();
  await expect(tech.getByRole("button", { name: "Cadrer" })).toBeVisible();
});
