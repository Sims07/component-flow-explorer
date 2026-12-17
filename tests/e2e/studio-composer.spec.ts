import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("composes directed paths, edits and groups exchanges without changing source data", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Composer", exact: true }).click();
  const studio = page.getByRole("main", { name: "Atelier de schémas" });
  await page.locator("#ssa-file").setInputFiles({
    name: "composition-fictive.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Nom;Émetteur;Récepteur;Etat\nPremier;Atlas;Relais;Futur\nSecond;Relais;Boréal;Existant\nAutre;Atlas;Relais;Futur",
    ),
  });
  await studio.getByRole("button", { name: "Ajouter : Atlas", exact: true }).click();
  await studio.getByRole("button", { name: "Ajouter : Boréal", exact: true }).click();
  await studio.getByRole("button", { name: "Ajuster", exact: true }).click();
  const atlas = studio.getByRole("button", { name: "Sélectionner : Atlas", exact: true });
  const boreal = studio.getByRole("button", { name: "Sélectionner : Boréal", exact: true });
  await atlas.click();
  await boreal.click({ modifiers: ["Control"] });
  await expect(studio.locator(".studio-selected")).toHaveCount(2);
  const before = await studio
    .locator(".studio-selected")
    .evaluateAll((nodes) => nodes.map((n) => parseFloat((n as HTMLElement).style.left)));
  await atlas.press("ArrowRight");
  await expect
    .poll(() =>
      studio
        .locator(".studio-selected")
        .evaluateAll((nodes) => nodes.map((n) => parseFloat((n as HTMLElement).style.left))),
    )
    .toEqual(before.map((x) => x + 10));
  await studio.getByRole("button", { name: "Compléter le chemin Atlas → Boréal" }).click();
  await expect(studio.locator(".studio-ssa")).toHaveCount(3);
  await expect(studio.locator(".studio-edge")).toHaveCount(2);
  await expect(studio.locator(".studio-edge.future")).toHaveCount(1);
  await studio.getByRole("checkbox", { name: /Autre/ }).check();
  await studio.getByRole("button", { name: "Regrouper les flux" }).click();
  await expect(studio.locator(".studio-edge")).toHaveCount(2);
  await studio.getByRole("button", { name: "Regrouper les flux" }).click();
  await expect(studio.locator(".studio-edge")).toHaveCount(3);
  await studio.getByRole("button", { name: "Disposition architecture" }).click();
  await studio.getByRole("button", { name: "Déplacer le flux : Premier", exact: true }).click();
  const connector = studio.locator(".studio-edge-selected");
  const route = await connector.getAttribute("d");
  await studio.getByRole("button", { name: "Libellé seul", exact: true }).click();
  const label = studio.getByRole("button", { name: "Déplacer le flux : Premier", exact: true });
  await label.press("ArrowRight");
  await expect(connector).toHaveAttribute("d", route!);
  await studio.getByRole("button", { name: "Ajouter un point", exact: true }).click();
  await expect(studio.locator(".studio-waypoint").first()).toBeVisible();
  await studio.locator(".studio-waypoint").first().press("ArrowRight");
  const download = page.waitForEvent("download");
  await studio.getByRole("button", { name: "Exporter en draw.io" }).click();
  const xml = await readFile((await (await download).path())!, "utf8");
  expect(xml).toContain('as="offset"');
  expect(xml).toContain('value="Premier"');
  expect(xml).toContain('value="Autre"');
  expect(xml).toContain('value="Second"');
});
