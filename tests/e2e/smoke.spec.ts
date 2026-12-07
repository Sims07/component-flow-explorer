import { expect, test } from "@playwright/test";
import { HEADERS } from "../../src/flow-exploration/domain/opex";
import { workbookBytes } from "../fixtures/workbook";

test("local import, filters, inspection and exports without external requests", async ({ page }) => {
  const external: string[] = [];
  await page.route("**/*", async (route) => {
    if (new URL(route.request().url()).origin === "http://127.0.0.1:4173") await route.continue();
    else {
      external.push(route.request().url());
      await route.abort();
    }
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Component Flow Explorer" })).toBeVisible();
  await expect(page.locator("#summary")).toContainText("5 flux");
  const row = HEADERS.map(() => "");
  const values = [...row];
  values[0] = "Échange fictif";
  values[3] = "Source";
  values[5] = "Cible";
  values[10] = "S";
  await page.locator("#file").setInputFiles({
    name: "fictif.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(HEADERS.join(";") + "\n" + values.join(";")),
  });
  await expect(page.locator("#status")).toContainText("25/25");
  await expect(page.locator("#summary")).toContainText("2 composants · 1 flux");
  await page.getByRole("button", { name: "Flux détaillés" }).click();
  await page.getByRole("button", { name: "Échange fictif" }).click();
  await expect(page.getByRole("complementary", { name: "Inspecteur" })).toContainText("CF Référencé");
  await page.getByRole("searchbox", { name: "Recherche" }).fill("inexistant");
  await expect(page.locator("#summary")).toContainText("0 flux");
  await page.getByRole("button", { name: "Réinitialiser les filtres" }).click();
  await expect(page.locator("#summary")).toContainText("1 flux");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exporter CSV filtré" }).click();
  expect((await download).suggestedFilename()).toBe("flux-filtres.csv");
  await page
    .locator("#file")
    .setInputFiles({
      name: "fictif.xlsx",
      mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      buffer: Buffer.from(workbookBytes()),
    });
  await expect(page.locator("#status")).toContainText("Echanges");
  await expect(page.locator("#summary")).toContainText("1 flux");
  await page.locator("#file").setInputFiles({ name: "bad.csv", mimeType: "text/csv", buffer: Buffer.from("invalid") });
  await expect(page.getByRole("alert")).toContainText("Jeu précédent conservé");
  await expect(page.locator("#summary")).toContainText("1 flux");
  expect(external).toEqual([]);
});
