import { expect, test } from "@playwright/test";
import { SSA_HEADERS } from "../../src/flow-exploration/domain/ssa-import";
import { startPwaPreview } from "../fixtures/pwa-preview";
import { ssaWorkbookBytes } from "../fixtures/ssa-workbook";

const ssa = (name = "export-ssa-fictif.csv") => ({
  name,
  mimeType: "text/csv",
  buffer: Buffer.from(
    [
      "Nom;Etat;Emetteur;Code SSA   Emetteur;Patrimoine   Emetteur;Url site projet   de l'Emetteur;Récepteur;Code SSA   Récepteur;Patrimoine   Récepteur;Url site projet   du Récepteur",
      "Lit dossier;Actif;Registre;SSA-01;Dossiers;https://example.test/registre;Archivage;SSA-02;Archives;",
      "Vérifie;Actif;Contrôle;SSA-03;Dossiers;;Registre;SSA-01;Dossiers;https://example.test/registre",
    ].join("\n"),
  ),
});

const technical = {
  name: "export-tech-fictif.csv",
  mimeType: "text/csv",
  buffer: Buffer.from(["Nom;Appelant;Appelé", "Transmission technique;Portail - Front;Facturation - API"].join("\n")),
};

test("keeps an existing technical import when SSA is added or an upload is sent to the wrong source", async ({
  page,
}) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Maille d’exploration" });
  const technicalTab = nav.getByRole("button", { name: "Composants techniques" });
  const ssaTab = nav.getByRole("button", { name: "SSA", exact: true });
  const bulkTab = nav.getByRole("button", { name: "Patrimoines" });
  const technicalInput = page.locator("#file");
  const ssaInput = page.locator("#ssa-file");
  const technicalStatus = page.locator("#status");
  const ssaStatus = page.locator("#ssa-source-status");

  // Start with just the technical source, written through the unchanged PWA import path.
  await expect(technicalInput).toBeEnabled();
  await technicalInput.setInputFiles(technical);
  await expect(page.locator("#clear-last-import")).not.toHaveAttribute("hidden", "");
  await expect(page.locator("#clear-last-import")).toBeEnabled();
  await page.reload();
  await expect(technicalStatus).toContainText(technical.name);

  await expect(ssaInput).toBeEnabled();
  await ssaInput.setInputFiles(ssa());
  await expect(page.locator("#ssa-source-label")).toHaveText(ssa().name);
  await expect(page.locator("#ssa-clear")).not.toHaveAttribute("hidden", "");
  await expect(page.locator("#ssa-clear")).toBeEnabled();
  await expect(ssaTab).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#technical-app")).toBeHidden();
  await expect(page.locator("#ssa-app")).toBeVisible();

  await bulkTab.click();
  await expect(bulkTab).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#ssa-app")).toBeVisible();
  await technicalTab.click();
  await page.getByRole("button", { name: "Flux détaillés", exact: true }).click();
  await expect(page.locator("#table")).toContainText("Transmission technique");
  await ssaTab.click();
  await technicalTab.click();
  await expect(page.locator("#table")).toContainText("Transmission technique");

  await ssaInput.setInputFiles(technical);
  await expect(ssaStatus).toContainText("Jeu précédent conservé");
  await technicalInput.setInputFiles(ssa());
  await expect(technicalStatus).toContainText("Jeu précédent conservé");
  await page.reload();
  await expect(technicalStatus).toContainText(technical.name);
  await expect(page.locator("#ssa-source-label")).toHaveText(ssa().name);

  await page.locator("#sources-trigger").click();
  await page.getByText("Copies locales et démonstration", { exact: true }).click();
  await page.getByRole("button", { name: "Effacer l’import SSA mémorisé", exact: true }).click();
  await expect(ssaStatus).toContainText("Import SSA mémorisé effacé");
  await page.reload();
  await expect(technicalStatus).toContainText(technical.name);
  await expect(ssaInput).toBeEnabled();
  await expect(ssaStatus).toBeHidden();
});

test("supports SSA without a technical import and a later replacement only switches that source", async ({ page }) => {
  await page.goto("/");
  const ssaInput = page.locator("#ssa-file");
  await expect(ssaInput).toBeEnabled();
  await ssaInput.setInputFiles(ssa());
  await expect(page.locator("#ssa-source-label")).toHaveText(ssa().name);
  await expect(page.locator("#ssa-clear")).not.toHaveAttribute("hidden", "");
  await expect(page.locator("#ssa-clear")).toBeEnabled();
  await ssaInput.setInputFiles({
    name: "nouvelle-version-ssa.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: Buffer.from(
      ssaWorkbookBytes({
        name: "Échanges",
        rows: [
          SSA_HEADERS,
          ["Dossier exporté", "Actif", "SSA Producteur", null, "Dossiers", "", "SSA Récepteur", null, "Archives", ""],
        ],
      }),
    ),
  });
  await expect(page.locator("#ssa-source-label")).toHaveText("nouvelle-version-ssa.xlsx / Échanges");
  await expect(page.locator("#ssa-clear")).toBeEnabled();
  await page.reload();
  await expect(page.locator("#ssa-source-label")).toHaveText("nouvelle-version-ssa.xlsx / Échanges");
  await expect(page.locator("#status")).toContainText("Données fictives");
  await page
    .getByRole("navigation", { name: "Maille d’exploration" })
    .getByRole("button", { name: "Patrimoines", exact: true })
    .click();
  const macro = page.locator("#ssa-app");
  await expect(macro).toBeVisible();
  await macro.getByRole("button", { name: "Cycles et métriques", exact: true }).click();
  await macro.getByRole("button", { name: "Dossiers", exact: true }).click();
  const inspector = macro.getByRole("complementary", { name: "Inspecteur SSA" });
  await inspector.getByText("1 sous-système(s) applicatif(s)", { exact: true }).click();
  await inspector.getByRole("button", { name: "Voir SSA Producteur", exact: true }).click();
  await expect(macro.getByLabel("Sous-système de référence")).toHaveValue("name:SSA Producteur");
  await expect(inspector.getByRole("heading", { name: "SSA Producteur", exact: true })).toBeVisible();
});

test("restores both source files from the installed PWA while offline", async ({ page }) => {
  const preview = await startPwaPreview();
  try {
    await page.goto(preview.appUrl);
    await expect
      .poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.active?.state ?? ""))
      .toBe("activated");
    await expect(page.locator("#file")).toBeEnabled();
    await page.locator("#file").setInputFiles(technical);
    await expect(page.locator("#clear-last-import")).not.toHaveAttribute("hidden", "");
    await expect(page.locator("#clear-last-import")).toBeEnabled();
    await expect(page.locator("#ssa-file")).toBeEnabled();
    await page.locator("#ssa-file").setInputFiles(ssa());
    await expect(page.locator("#ssa-clear")).not.toHaveAttribute("hidden", "");
    await expect(page.locator("#ssa-clear")).toBeEnabled();
    preview.setAppOffline(true);
    await page.reload();
    await expect(page.locator("#status")).toContainText(technical.name);
    await expect(page.locator("#ssa-source-label")).toHaveText(ssa().name);
    await page
      .getByRole("navigation", { name: "Maille d’exploration" })
      .getByRole("button", { name: "SSA", exact: true })
      .click();
    await expect(page.locator("#ssa-summary")).toContainText("3 SSA");
  } finally {
    await preview.close();
  }
});
