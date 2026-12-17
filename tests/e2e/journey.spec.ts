import { expect, test } from "@playwright/test";
test("home search, inspector trail and browser back preserve the selected flow and map zoom", async ({ page }) => {
  await page.goto("/");
  const home = page.locator("#journey-home"),
    input = page.locator("#discovery-query");
  await expect(page.locator("#technical-app .ds-views button:visible")).toHaveCount(4);
  await page.locator("#zoom-in").click();
  const zoom = await page.locator("#zoom-level").textContent();
  await home.click();
  await input.fill("consultation");
  await page.locator("#discovery-results button").first().click();
  await expect(page.locator("#inspector h3").first()).toHaveText("Consultation");
  await page
    .locator("#inspector")
    .getByRole("button", { name: /Inspecter Portail/ })
    .click();
  await expect(page.locator("#trail")).toContainText("Portail");
  await page.locator("[data-inspector-back]").click();
  await expect(page.locator("#inspector h3").first()).toHaveText("Consultation");
  await page.goBack();
  await expect(input).toHaveValue("consultation");
  await page.goBack();
  await expect(page.locator("#zoom-level")).toHaveText(zoom!);
  await page.locator("#journey-next").click();
  await expect(input).toBeVisible();
  await expect(page.locator("#recent")).toContainText("Cartographie");
  expect(page.url()).not.toContain("consultation");
  await page.locator("#discovery-actions").getByText("Ouvrir les sources").click();
  await expect(page.locator(".source-menu")).toBeVisible();
});
test("back from dependencies restores sorted metrics, forward restores focus", async ({ page }) => {
  await page.goto("/");
  await page.locator("#analyse-space").click();
  await page.locator('[data-view="metrics"]').click();
  const table = page.getByRole("table", { name: "Composants · 5/5" });
  const heading = table.getByRole("columnheader", { name: "Sortants" });
  await heading.getByRole("button").click();
  await table.getByRole("button", { name: "Référentiel" }).click();
  await expect(page.locator("#focus-controls")).toBeVisible();
  await page.goBack();
  await expect(heading).toHaveAttribute("aria-sort", "descending");
  await page.goForward();
  await expect(page.locator("#inspector h3").first()).toContainText("Référentiel");
});
