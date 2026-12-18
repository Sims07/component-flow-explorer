import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { lineageMatrix } from "../fixtures/lineage";
import { ssaWorkbookBytes } from "../fixtures/ssa-workbook";

test("builds an architecture diagram from both existing sources and exports an editable drawing", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  const entry = page.getByRole("button", { name: "Composer", exact: true });
  const studio = page.getByRole("main", { name: "Atelier de schémas" });
  await entry.click();
  await expect(studio.getByText("Importe tes échanges SSA", { exact: false })).toBeVisible();
  const sources = page.locator("#ssa-file");
  await expect(sources).toBeEnabled();
  await sources.setInputFiles({
    name: "échanges-fictifs.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Nom;Émetteur;Patrimoine Émetteur;Récepteur;Patrimoine Récepteur\nConsulter;Atlas;Dossiers;Boréal;Archives\nVérifier;Atlas;Dossiers;Boréal;Archives\nArchiver;Boréal;Archives;Atlas;Dossiers",
    ),
  });
  const atlas = studio.getByRole("button", { name: "Ajouter : Atlas", exact: true });
  await expect(atlas).toBeEnabled();
  const drop = studio.getByLabel("Zone de dépôt des SSA");
  if (isMobile) await atlas.tap();
  else await atlas.dragTo(drop, { targetPosition: { x: 50, y: 95 } });
  await expect(studio.getByRole("button", { name: "Sélectionner : Atlas" })).toBeVisible();
  const lineage = page.locator("#lineage-file");
  await expect(lineage).toBeEnabled();
  await lineage.setInputFiles({
    name: "référentiel-fictif.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: Buffer.from(ssaWorkbookBytes({ name: "Composition", rows: lineageMatrix })),
  });
  const expand = studio.getByRole("button", { name: "Déplier : Atlas" });
  await expect(expand).toBeEnabled();
  await expand.click();
  await expect(studio.locator(".studio-cl").getByText("CL Partagé")).toBeVisible();
  const info = studio.locator(".studio-selection");
  const handle = studio.getByRole("button", { name: "Sélectionner : Atlas", exact: true });
  const archived = studio.getByRole("button", { name: "CL · CL Hérité", exact: true });
  await expect(archived).toHaveAttribute("data-component-state", "retiring");
  await expect(archived).toHaveCSS("border-top-color", "rgb(168, 70, 50)");
  await handle.press("Enter");
  await expect(handle).toHaveCSS("color", "rgb(23, 44, 40)");
  const atlasCard = handle.locator("xpath=ancestor::article");
  const halo = "rgba(0, 173, 133, 0.32) 0px 0px 0px 6px";
  await expect(atlasCard).toHaveCSS("box-shadow", halo);
  await expect(atlasCard).toHaveCSS("outline-color", "rgb(0, 116, 94)");
  await expect(atlasCard).toHaveCSS("border-top-color", "rgb(65, 111, 161)");
  await info.getByLabel("État du composant dans ce schéma").selectOption("modified");
  await expect(atlasCard).toHaveCSS("border-top-color", "rgb(163, 83, 18)");
  await expect(atlasCard).toHaveCSS("box-shadow", halo);
  await expect(handle).toHaveCSS("color", "rgb(23, 44, 40)");

  await studio.getByRole("button", { name: "Sélectionner : Atlas" }).click();
  await expect(info).toContainText("Démonstration");
  const co = studio.locator(".studio-co").filter({ hasText: "CO--Socle" });
  await co.getByText("CO--Socle").click();
  await expect(info).toContainText("CL Partagé");
  await expect(co).toHaveCSS("box-shadow", halo);
  await expect(atlasCard).not.toHaveCSS("box-shadow", halo);
  const cl = studio.getByRole("button", { name: "CL · CL Partagé", exact: true });
  await cl.click();
  await expect(cl).toHaveCSS("box-shadow", halo);
  await expect(co).not.toHaveCSS("box-shadow", halo);
  await expect(info).toContainText("Module Atlas");
  await expect(studio.getByRole("button", { name: "CL · CL Partagé", exact: true })).toHaveCSS(
    "color",
    "rgb(23, 44, 40)",
  );
  await expect(info).toContainText("Actif");
  await cl.press("Escape");
  await expect(cl).toHaveAttribute("aria-pressed", "false");
  await expect(cl).not.toHaveCSS("box-shadow", halo);
  await archived.click();
  await expect(archived).toHaveCSS("box-shadow", halo);
  await expect(archived).toHaveCSS("border-top-color", "rgb(168, 70, 50)");
  await studio.getByRole("button", { name: "Ajouter : Boréal" }).click();
  await expect(studio.getByRole("checkbox")).toHaveCount(3);
  await expect(studio.locator(".studio-edge")).toHaveCount(0);
  await studio.getByRole("checkbox", { name: /Consulter/ }).check();
  await expect(studio.locator(".studio-edge.imported")).toHaveCount(1);
  await expect(studio.locator(".studio-edge.imported")).toHaveCSS("stroke", "rgb(65, 111, 161)");
  await expect(studio.locator("#studio-arrow-imported-unknown path")).toHaveCSS("stroke", "rgb(65, 111, 161)");
  await expect(studio.getByRole("button", { name: "Déplacer le flux : Consulter", exact: true })).toHaveCSS(
    "color",
    "rgb(65, 111, 161)",
  );
  await expect(studio.getByText("1 affiché sur 3")).toBeVisible();

  const card = studio.getByRole("button", { name: "Sélectionner : Atlas" });
  const geometry = studio.locator("article.studio-ssa").first();
  const x = await geometry.evaluate((el: HTMLElement) => parseFloat(el.style.left));
  await card.press("Shift+ArrowRight");
  await expect(geometry).toHaveCSS("left", x + 40 + "px");
  const add = studio.getByRole("button", { name: "+ Composant libre", exact: true });
  await add.click();
  const modal = page.getByRole("dialog", { name: "Ajouter un composant" });
  await modal.getByLabel("Nom du composant").fill("API cible");
  await modal.getByRole("button", { name: "Valider" }).click();
  const free = studio.getByRole("button", { name: "Sélectionner : API cible" });
  await expect(free.locator("xpath=ancestor::article")).toHaveCSS("box-shadow", halo);
  await studio.getByRole("button", { name: "Tracer un flux" }).click();
  await studio.getByRole("button", { name: "Sélectionner : API cible" }).click();
  await studio.getByRole("button", { name: "Sélectionner : Boréal" }).click();
  const link = page.getByRole("dialog", { name: "Tracer un flux" });
  await link.getByLabel("Libellé du flux").fill("Flux cible");
  await link.getByRole("button", { name: "Valider" }).click();
  await expect(studio.locator(".studio-edge.manual")).toHaveCount(1);
  await expect(studio.locator(".studio-edge.manual")).toHaveCSS("stroke", "rgb(0, 107, 84)");
  await expect(studio.locator("#studio-arrow-manual-unknown path")).toHaveCSS("stroke", "rgb(0, 107, 84)");
  await expect(studio.getByRole("button", { name: "Déplacer le flux : Flux cible", exact: true })).toHaveCSS(
    "color",
    "rgb(0, 107, 84)",
  );
  const downloadPromise = page.waitForEvent("download");
  await studio.getByRole("button", { name: "Exporter en draw.io" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.drawio$/);
  const xml = await readFile((await download.path())!, "utf8");
  expect(xml).toContain("CL Partagé");
  expect(xml).toContain("strokeColor=#a35312;fillColor=#fff2e1");
  expect(xml).toContain("strokeColor=#a84632;fillColor=#fdf0ef");
  expect(xml).toMatch(/value="Flux cible" style="[^"]*strokeColor=#006b54/);
  expect(xml).toMatch(/value="Consulter" style="[^"]*strokeColor=#416fa1/);
  expect(xml).not.toContain("Vérifier");

  await page.reload();
  await entry.click();
  await expect(studio.locator(".studio-edge")).toHaveCount(2);
  await expect(geometry).toHaveCSS("left", x + 40 + "px");
  await expect(atlasCard).toHaveAttribute("data-component-state", "modified");
  await studio.getByRole("button", { name: "Nouveau", exact: true }).click();
  const newDialog = page.getByRole("dialog", { name: "Nouveau schéma" });
  await newDialog.getByLabel("Nom du schéma").fill("Schéma cible");
  await newDialog.getByRole("button", { name: "Valider" }).click();
  await expect(studio.locator(".studio-card")).toHaveCount(0);
  await studio.getByLabel("Schémas enregistrés").selectOption({ label: "Nouveau schéma" });
  await expect(studio.locator(".studio-edge")).toHaveCount(2);
  const remove = studio.getByRole("button", { name: "Retirer du schéma : Boréal", exact: true });
  await remove.click();
  await expect(remove).toHaveCount(0);
  await expect(studio.locator(".studio-edge")).toHaveCount(0);
  await expect(studio.getByRole("button", { name: "Sélectionner : Atlas" })).toBeVisible();
  await expect(studio.getByRole("button", { name: "Sélectionner : API cible" })).toBeVisible();
  const addBack = studio.getByRole("button", { name: "Ajouter : Boréal" });
  await expect(addBack).toBeEnabled();

  const undo = studio.getByRole("button", { name: "Annuler", exact: true });
  await expect(undo).toBeFocused();
  await undo.press("Enter");
  await expect(remove).toBeVisible();
  await expect(studio.locator(".studio-edge.imported")).toHaveCount(1);
  await expect(studio.locator(".studio-edge.manual")).toHaveCount(1);

  await remove.click();
  await page.reload();
  await entry.click();
  await expect(remove).toHaveCount(0);
  await expect(studio.locator(".studio-edge")).toHaveCount(0);
  await expect(addBack).toBeEnabled();
  await addBack.click();
  await expect(remove).toBeVisible();
  await expect(studio.getByRole("checkbox")).toHaveCount(3);
  await entry.click();
  await expect(studio).toBeVisible();
  await page.locator("#explore-space").click();
  await expect(studio).toBeHidden();
  await expect(page.getByLabel("Périmètre")).toBeVisible();
});

test("removes a note directly from the diagram, with undo and persistence", async ({ page }) => {
  await page.goto("/");
  const entry = page.getByRole("button", { name: "Composer", exact: true });
  const studio = page.getByRole("main", { name: "Atelier de schémas" });
  await entry.click();
  await studio.getByRole("button", { name: "+ Note", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Ajouter une note" });
  await dialog.getByLabel("Texte de la note").fill("Hypothèse à vérifier");
  await dialog.getByRole("button", { name: "Valider" }).click();

  const note = studio.getByRole("button", { name: "Sélectionner : Hypothèse à vérifier", exact: true });
  const remove = studio.getByRole("button", { name: "Retirer du schéma : Hypothèse à vérifier", exact: true });
  await expect(note).toBeVisible();
  await remove.click();
  await expect(note).toHaveCount(0);

  const undo = studio.getByRole("button", { name: "Annuler", exact: true });
  await expect(undo).toBeFocused();
  await undo.press("Enter");
  await expect(note).toBeVisible();

  await remove.click();
  await page.reload();
  await entry.click();
  await expect(studio).toBeVisible();
  await expect(note).toHaveCount(0);
});
