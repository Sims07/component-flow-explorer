import { expect, test } from "@playwright/test";
import { SSA_HEADERS } from "../../src/flow-exploration/domain/ssa-import";

test("explores one imported SSA graph at two resolutions without mixing the view state", async ({ page }) => {
  await page.goto("/");
  const file = {
    name: "vue-ssa-fictive.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      [
        SSA_HEADERS.join(";"),
        "Lit dossier;Actif;Registre;001;Dossiers;https://example.test/registre;Archivage;002;Archives;",
        "Vérifie;Actif;Contrôle;003;Dossiers;;Registre;001;Dossiers;https://example.test/registre",
        "Classe;Prévu;Registre;001;Dossiers;;Non affecté;004;;",
      ].join("\n"),
    ),
  };
  await expect(page.locator("#ssa-file")).toBeEnabled();
  await page.locator("#ssa-file").setInputFiles(file);
  const macro = page.locator("#ssa-app");
  const grain = page.getByRole("navigation", { name: "Maille d’exploration" });
  const ssa = grain.getByRole("button", { name: "SSA", exact: true });
  const heritage = grain.getByRole("button", { name: "Patrimoines", exact: true });
  await expect(ssa).toHaveAttribute("aria-pressed", "true");
  await expect(macro.getByRole("img", { name: "Graphe des échanges SSA" }).locator("canvas").first()).toBeVisible();

  await macro.getByLabel("État de l’échange").selectOption("v:Actif");
  await macro.getByRole("button", { name: "Matrice DSM", exact: true }).click();
  await expect(macro.locator(".ds-scorecard")).toContainText("lignes = émetteurs");
  await expect(macro.getByLabel("Type de flux")).toHaveCount(0);
  await macro.getByRole("button", { name: /Registre \(001\) → Archivage \(002\) : 1 échanges/ }).click();
  const inspector = macro.getByRole("complementary", { name: "Inspecteur SSA" });
  await inspector.getByRole("button", { name: "Lit dossier", exact: true }).click();
  const project = inspector.getByRole("link", { name: "Ouvrir le site projet" });
  await expect(project).toHaveAttribute("href", "https://example.test/registre");
  await expect(project).toHaveAttribute("rel", "noopener noreferrer");

  await heritage.click();
  await expect(macro.getByLabel("État de l’échange")).toHaveValue("");
  await expect(macro.getByRole("status")).toContainText("1 internes · 1 transverses · 1 indéterminés");
  await macro.getByRole("button", { name: "Cycles et métriques", exact: true }).click();
  await ssa.click();
  await expect(macro.getByLabel("État de l’échange")).toHaveValue("v:Actif");
  await expect(macro.getByRole("button", { name: "Matrice DSM", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(inspector.getByRole("heading", { name: "Lit dossier" })).toBeVisible();

  await heritage.click();
  await expect(macro.getByRole("button", { name: "Cycles et métriques", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await macro.getByRole("button", { name: "Dossiers", exact: true }).click();
  await inspector.getByText("2 sous-système(s) applicatif(s)", { exact: true }).click();
  await inspector.getByRole("button", { name: "Voir le SSA 001", exact: true }).click();
  await expect(ssa).toHaveAttribute("aria-pressed", "true");
  await expect(macro.getByLabel("Sous-système de référence")).toHaveValue("name:Registre");
  await macro.getByLabel("Profondeur").selectOption("all");
  await expect(macro.getByRole("status")).toContainText("2 sous-système(s) applicatif(s)");
  await expect(inspector.getByRole("heading", { name: "Registre (001)", exact: true })).toBeVisible();
});
