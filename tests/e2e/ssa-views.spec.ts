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
  const scope = page.getByRole("combobox", { name: "Périmètre" });
  await expect(scope).toHaveValue("ssa");
  await expect(macro.getByRole("img", { name: "Graphe des échanges SSA" }).locator("canvas").first()).toBeVisible();

  await macro.getByLabel("État de l’échange").selectOption("v:Actif");
  await page.locator("#analyse-space").click();
  await macro.getByRole("button", { name: "Matrice DSM", exact: true }).click();
  await expect(macro.locator(".ds-scorecard")).toContainText("lignes = émetteurs");
  await expect(macro.getByLabel("Type de flux")).toHaveCount(0);
  await macro.getByRole("button", { name: /Registre \(001\) → Archivage \(002\) : 1 échanges/ }).click();
  const inspector = macro.getByRole("complementary", { name: "Inspecteur SSA" });
  await inspector.getByRole("button", { name: "Lit dossier", exact: true }).click();
  const project = inspector.getByRole("link", { name: "Ouvrir le site projet" });
  await expect(project).toHaveAttribute("href", "https://example.test/registre");
  await expect(project).toHaveAttribute("rel", "noopener noreferrer");

  await scope.selectOption("patrimoine");
  await expect(macro.getByLabel("État de l’échange")).toHaveValue("");
  await expect(page.locator("#ssa-summary > div")).toHaveText([
    "3 patrimoines",
    "3 échanges",
    "1 interne",
    "1 transverse",
    "1 indéterminé",
  ]);
  await page.locator("#analyse-space").click();
  await macro.getByRole("button", { name: "Cycles et métriques", exact: true }).click();
  await scope.selectOption("ssa");
  await expect(macro.getByLabel("État de l’échange")).toHaveValue("v:Actif");
  await expect(macro.getByRole("button", { name: "Matrice DSM", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(inspector.getByRole("heading", { name: "Lit dossier" })).toBeVisible();

  await scope.selectOption("patrimoine");
  await expect(macro.getByRole("button", { name: "Cycles et métriques", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await macro.getByRole("button", { name: "Dossiers", exact: true }).click();
  await inspector.getByText("2 sous-système(s) applicatif(s)", { exact: true }).click();
  await inspector.getByRole("button", { name: "Voir le SSA 001", exact: true }).click();
  await expect(scope).toHaveValue("ssa");
  await expect(macro.getByLabel("Sous-système de référence")).toHaveValue("name:Registre");
  await macro.getByLabel("Profondeur").selectOption("all");
  await expect(page.locator("#ssa-summary")).toContainText("2 SSA");
  await expect(inspector.getByRole("heading", { name: "Registre (001)", exact: true })).toBeVisible();
});

test("macro graphs offer readable zoom, visual legend, and independent layouts", async ({ page }) => {
  await page.goto("/");
  const rows = Array.from({ length: 232 }, (_, i) => {
    const source = i % 70;
    const target = (source + 1 + Math.floor(i / 70)) % 70;
    return [
      "Échange fictif " + i,
      i % 2 ? "Actif" : "Prévu",
      "SSA " + source,
      "",
      "Groupe " + (source % 10),
      "",
      "SSA " + target,
      "",
      "Groupe " + (target % 10),
      "",
    ].join(";");
  });
  const input = page.locator("#ssa-file");
  await expect(input).toBeEnabled();
  await input.setInputFiles({
    name: "carte-macro-fictive.csv",
    mimeType: "text/csv",
    buffer: Buffer.from([SSA_HEADERS.join(";"), ...rows].join("\n")),
  });
  const macro = page.locator("#ssa-app");
  const legend = macro.locator(".ssa-color-legend");
  const layout = macro.getByLabel("Disposition");
  await expect(legend).toContainText("Flèches : état de l’échange");
  await expect(legend).toContainText("Groupe 0");
  await expect(legend).toContainText("Prévu");
  const canvas = macro.locator('#ssa-graph canvas[data-id$="-node"]');
  await expect
    .poll(() => canvas.evaluate((el: HTMLCanvasElement) => el.width / el.getBoundingClientRect().width))
    .toBeGreaterThanOrEqual(1.45);
  const graphBox = await canvas.boundingBox();
  const legendBox = await legend.boundingBox();
  expect(graphBox).not.toBeNull();
  expect(legendBox).not.toBeNull();
  expect(legendBox!.x).toBeGreaterThan(graphBox!.x + graphBox!.width / 2);
  const zoom = macro.getByLabel("Niveau de zoom");
  await macro.getByRole("button", { name: "Cadrer" }).click();
  await expect.poll(async () => Number.parseInt((await zoom.textContent()) ?? "")).toBeLessThan(100);
  await macro.getByRole("button", { name: "Lire à 100 %" }).click();
  await expect(zoom).toHaveText("100 %");
  await macro.getByRole("button", { name: "Agrandir" }).click();
  await expect(zoom).toHaveText("135 %");

  await layout.selectOption({ label: "Hiérarchique" });
  await expect(layout).toHaveValue("breadthfirst");
  const scope = page.getByRole("combobox", { name: "Périmètre" });
  await scope.selectOption("patrimoine");
  await expect(layout).toHaveValue("circle");
  await expect(legend).toContainText("Nœuds : patrimoine");
  await expect(legend).toContainText("Entre patrimoines");
  await expect(macro.getByRole("checkbox", { name: "Totaux sur les flèches" })).not.toBeChecked();
  await layout.selectOption({ label: "Force dirigée" });
  await expect(macro.getByText("Calcul de la disposition…")).toBeHidden();
  await expect(canvas).toBeVisible();
  await scope.selectOption("ssa");
  await expect(layout).toHaveValue("breadthfirst");
});

test("the mobile color legend stays accessible without a tall list above the chart", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const input = page.locator("#ssa-file");
  await expect(input).toBeEnabled();
  await input.setInputFiles({
    name: "mobile-fictif.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Nom;Émetteur;Récepteur;Patrimoine Émetteur;Patrimoine Récepteur\nFlux fictif;SSA A;SSA B;Groupe A;Groupe B",
    ),
  });
  const macro = page.locator("#ssa-app");
  const legend = macro.locator(".ssa-color-legend");
  await expect(legend.locator("summary")).toBeVisible();
  await expect(legend.getByText("Groupe A", { exact: true })).toBeHidden();
  await legend.locator("summary").click();
  await expect(legend.getByText("Groupe A", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("the DSM explains local patterns and reveals their cells across pages without conflating aggregates and SSA", async ({
  page,
}) => {
  await page.goto("/");
  const rows = [
    "Aller synthétique;Actif;Alpha;001;Métier A;;Zulu;002;Métier B;",
    "Retour synthétique;Prévu;Zulu;002;Métier B;;Alpha;001;Métier A;",
    ...Array.from({ length: 22 }, (_, i) => `Lecture ${i};Actif;Module ${i};;Métier A;;Zulu;002;Métier B;`),
  ];
  const input = page.locator("#ssa-file");
  await expect(input).toBeEnabled();
  await input.setInputFiles({
    name: "motifs-demonstration.csv",
    mimeType: "text/csv",
    buffer: Buffer.from([SSA_HEADERS.join(";"), ...rows].join("\n")),
  });
  const macro = page.locator("#ssa-app");
  await expect(page.locator("#exploration-scope")).toHaveValue("ssa");
  const dsm = macro.getByRole("button", { name: "Matrice DSM", exact: true });
  await page.locator("#analyse-space").click();
  await dsm.click();
  const panel = macro.locator(".dsm-patterns");
  await expect(panel).toContainText("Cycle structurel");
  await expect(panel).toContainText("23 émetteurs distincts");
  await macro.getByLabel("Ordre des axes").selectOption("name");
  await panel
    .getByRole("button", { name: /Voir une cellule : Alpha .* → Zulu/ })
    .first()
    .click();
  await expect(macro.getByLabel("Émetteurs")).toHaveValue("0");
  await expect(macro.getByLabel("Récepteurs")).toHaveValue("20");
  const evidence = macro.locator('[data-dsm-evidence="true"]');
  await expect(evidence).toBeFocused();
  await evidence.press("Enter");
  await expect(macro.getByRole("button", { name: "Aller synthétique", exact: true })).toBeVisible();

  await macro.getByLabel("État de l’échange").selectOption("v:Actif");
  await expect(panel).not.toContainText("Cycle structurel");
  await expect(evidence).toHaveCount(0);

  await page.getByRole("combobox", { name: "Périmètre" }).selectOption("patrimoine");
  await page.locator("#analyse-space").click();
  await dsm.click();
  await expect(panel).toContainText("Cases en miroir");
  await expect(panel).toContainText("ne prouve pas un cycle");
  await expect(panel).not.toContainText("Cycle structurel");
});
