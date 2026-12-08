import { expect, test } from "@playwright/test";

test("the three grains share the same compact overview with silent restore", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./");
  await expect(page.locator("#file")).toBeEnabled();
  await page.locator("#file").setInputFiles({
    name: "tech-synthétique.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Nom;Appelant;Appelé\nTest;Front-A;Service-B\n"),
  });
  await expect(page.locator("#clear-last-import")).not.toHaveAttribute("hidden", "");
  await expect(page.locator("#clear-last-import")).toBeEnabled();
  await expect(page.locator("#ssa-file")).toBeEnabled();
  await page.locator("#ssa-file").setInputFiles({
    name: "ssa-synthétique.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Nom;Émetteur;Patrimoine Émetteur;Récepteur;Patrimoine Récepteur\nFlux;SSA-A;Pôle-A;SSA-B;Pôle-B\n",
    ),
  });
  await expect(page.locator("#ssa-clear")).not.toHaveAttribute("hidden", "");
  await expect(page.locator("#ssa-clear")).toBeEnabled();
  await page.reload();

  const tech = page.locator("#summary");
  const macro = page.locator("#ssa-summary");
  const nav = page.getByRole("navigation", { name: "Maille d’exploration" });
  await expect(tech).toBeVisible();
  await expect(tech).toContainText("2 composants");
  await expect(tech).toContainText("1 flux");
  const techTop = (await tech.boundingBox())!.y;

  await nav.getByRole("button", { name: "SSA", exact: true }).click();
  await expect(macro.locator(":scope > div")).toHaveText(["2 SSA", "1 échange"]);
  expect((await macro.boundingBox())!.y).toBe(techTop);

  await nav.getByRole("button", { name: "Patrimoines", exact: true }).click();
  await expect(macro).toContainText("2 patrimoines");
  await expect(macro).toContainText("1 échange");
  expect((await macro.boundingBox())!.y).toBe(techTop);

  await expect(page.locator("body > header")).toContainText("Version");
  await expect(page.locator("#app-update-status")).toBeHidden();
  await expect(page.locator("#last-import-status")).toHaveAttribute("hidden", "");
  await expect(page.locator("#ssa-source-status")).toHaveAttribute("hidden", "");
  await page.locator("#sources-trigger").click();
  await expect(page.locator("#technical-source-label")).toHaveText("tech-synthétique.csv");
  await expect(page.locator("#ssa-source-label")).toHaveText("ssa-synthétique.csv");
  await expect(page.locator(".source-menu")).not.toContainText(
    /import .*restauré|dernier import mémorisé sur cet appareil/i,
  );
});
