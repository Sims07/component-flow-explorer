import { expect, test } from "@playwright/test";
import { lineageMatrix } from "../fixtures/lineage";

test("follow a shared CL from a patrimoine to a real flow, then return to the same branch", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#file")).toBeEnabled();
  await page.locator("#file").setInputFiles({
    name: "test.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Nom;Appelant;Appelé\nConsulter;CL Partagé;API Démo"),
  });
  await expect(page.locator("#technical-source-label")).toHaveText("test.csv");
  await page.locator("#lineage-file").setInputFiles({
    name: "ref.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(lineageMatrix.map((row) => row.join(";")).join("\n")),
  });
  await expect(page.locator("#lineage-app")).toBeVisible();
  await page.locator("#journey-home").click();
  await page.locator("#guided").click();
  const panel = page.locator("#guide-panel");
  const pick = async (label: string) => panel.locator(".guide-items button").filter({ hasText: label }).first().click();
  for (const label of ["Du patrimoine", "Dossiers", "SSA--Atlas", "CO--Socle", "CL Partagé", "Consulter"])
    await pick(label);
  await expect(page.locator("#inspector h3").first()).toHaveText("Consulter");
  await page.goBack();
  await expect(panel.locator("h2")).toHaveText("CL Partagé");
  await expect(panel.locator("nav")).toContainText("CO--Socle");
  await panel.locator("nav").getByText("SSA--Atlas").click();
  await pick("Voir la composition");
  await page.locator("#lineage-app").getByRole("button", { name: "CL · CL Partagé", exact: true }).click();
  await page.locator("#lineage-app").getByRole("button", { name: "Voir les flux" }).click();
  await expect(panel).toContainText("Consulter");
  await page.locator("#journey-home").click();
  await page.locator("#guided").click();
  await pick("Qualité des rapprochements");
  await panel.getByRole("button", { name: /Sans correspondance/ }).click();
  await expect(panel).toContainText("CL Hérité");
});
test("partial imports keep independent paths usable on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.locator("#journey-home").click();
  await page.locator("#guided").click();
  const panel = page.locator("#guide-panel");
  await expect(panel).toContainText("Démonstration");
  await panel.getByText("Couplages synchrones").click();
  await expect(panel).toContainText("Consultation");
  await expect(panel).not.toContainText("Notification");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("deprecated CL dashboard uses the available width and opens details in place", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.locator("#lineage-file").setInputFiles({
    name: "ref.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(lineageMatrix.map((row) => row.join(";")).join("\n")),
  });
  await expect(page.locator("#lineage-app")).toBeVisible();
  await page.locator("#journey-home").click();
  await page.locator("#guided").click();
  const panel = page.locator("#guide-panel");
  await panel.getByRole("button", { name: /CL dépréciés/ }).click();
  await expect(panel.getByRole("table")).toContainText("CL Hérité");
  expect((await panel.boundingBox())!.width).toBeGreaterThan(1200);
  await panel.getByRole("button", { name: "CL Hérité", exact: true }).click();
  await expect(panel.getByRole("complementary")).toContainText("SSA--Atlas");
  await expect(panel.getByRole("heading", { name: "CL dépréciés" })).toBeVisible();
  await panel.getByRole("button", { name: "Fermer le détail" }).click();
  await expect(panel.getByRole("button", { name: "CL Hérité", exact: true })).toBeFocused();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await panel.getByRole("button", { name: "CL Hérité", exact: true }).click();
  await expect(panel.getByRole("complementary")).toContainText("SSA--Atlas");
});
