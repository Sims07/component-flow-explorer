import { expect, test } from "@playwright/test";

test("the scope selector preserves the compact overview and silent restore", async ({ page }) => {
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
  const diagnostic = page.waitForEvent("console", (message) =>
    message.text().includes("[SSA] Avertissements d’import :"),
  );
  await page.locator("#ssa-file").setInputFiles({
    name: "ssa-synthétique.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Nom;Émetteur;Patrimoine Émetteur;Récepteur;Patrimoine Récepteur\nFlux;SSA-A;Pôle-A;SSA-B;Pôle-B\nLibellé privé simulé;;Pôle-A;SSA-B;Pôle-B\n",
    ),
  });
  const imported = (await diagnostic).text();
  expect(imported).toContain("Lignes ignorées");
  expect(imported).not.toContain("Libellé privé simulé");
  await expect(page.locator("#ssa-clear")).not.toHaveAttribute("hidden", "");
  await expect(page.locator("#ssa-clear")).toBeEnabled();
  const restored = page.waitForEvent("console", (message) =>
    message.text().includes("[SSA] Avertissements de l’import restauré :"),
  );
  await page.reload();
  expect((await restored).text()).toContain(": 1");

  const tech = page.locator("#summary");
  const macro = page.locator("#ssa-summary");
  const scope = page.getByRole("combobox", { name: "Périmètre" });
  await expect(scope.locator("option")).toHaveText([
    "Composants techniques",
    "SSA",
    "Patrimoines",
    "Référentiel SSA / CO / CL",
  ]);
  await expect(scope).toHaveValue("technical");
  await expect(tech).toBeVisible();
  await expect(tech).toContainText("2 composants");
  await expect(tech).toContainText("1 flux");
  const techTop = (await tech.boundingBox())!.y;
  const numberSize = await tech
    .locator("strong")
    .first()
    .evaluate((number) => parseFloat(getComputedStyle(number).fontSize));
  expect(numberSize).toBeGreaterThanOrEqual(20);
  const tabs = page.locator("#ssa-app nav");
  const filters = page.locator("#ssa-app .ssa-controls").first();
  const assertOrder = async () => {
    expect((await macro.boundingBox())!.y).toBeLessThan((await tabs.boundingBox())!.y);
    expect((await tabs.boundingBox())!.y).toBeLessThan((await filters.boundingBox())!.y);
    await expect(page.locator("#ssa-app")).not.toContainText(/avertissement/i);
  };

  await scope.selectOption("ssa");
  await expect(macro.locator(":scope > div")).toHaveText(["2 SSA", "1 échange"]);
  expect((await macro.boundingBox())!.y).toBe(techTop);
  await assertOrder();

  await scope.selectOption("patrimoine");
  await expect(macro).toContainText("2 patrimoines");
  await expect(macro).toContainText("1 échange");
  expect((await macro.boundingBox())!.y).toBe(techTop);
  await assertOrder();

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
