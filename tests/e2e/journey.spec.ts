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

test("home gives primary tasks a distinct hierarchy and keeps dense workspace controls", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.locator("#journey-home").click();
  const home = page.locator("#discovery");
  const search = page.locator("#discovery-query");
  const card = home.getByRole("button", { name: "Ouvrir Explorer" });
  const title = page.locator("#discovery-title");
  const titleSize = await title.evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
  const cardSize = await card.locator("strong").evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
  const metricSize = await home
    .locator(".ds-stats strong")
    .first()
    .evaluate((node) => parseFloat(getComputedStyle(node).fontSize));
  expect(titleSize).toBeGreaterThanOrEqual(28);
  expect(cardSize).toBeGreaterThanOrEqual(19);
  expect(metricSize).toBeGreaterThanOrEqual(31);
  expect((await search.boundingBox())!.height).toBeGreaterThanOrEqual(48);
  expect((await home.boundingBox())!.width).toBeGreaterThan(1100);
  expect((await card.boundingBox())!.height).toBeGreaterThan(110);
  await expect(home.getByText("Cartographie technique", { exact: true })).toBeVisible();
  await expect(home.getByText("SSA référencés", { exact: true })).toHaveCount(0);
  await card.click();
  await expect(page.locator("#technical-app")).toBeVisible();
  await expect(page.locator("#explore-space")).toHaveAttribute("aria-pressed", "true");
  expect((await page.locator("#zoom-in").boundingBox())!.height).toBeLessThan(42);
  await page.locator("#journey-home").click();
  await home.getByRole("button", { name: "Ouvrir Analyser" }).click();
  await expect(page.locator("#analyse-space")).toHaveAttribute("aria-pressed", "true");
  await page.locator("#journey-home").click();
  await home.getByRole("button", { name: "Ouvrir Composer" }).click();
  await expect(page.locator("#studio-app")).toBeVisible();
  await page.locator("#journey-home").click();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const explorer = (await card.boundingBox())!;
  const analyser = (await home.getByRole("button", { name: "Ouvrir Analyser" }).boundingBox())!;
  expect(analyser.y).toBeGreaterThan(explorer.y + explorer.height - 1);
  await card.focus();
  await expect(card).toBeFocused();
  await card.press("Enter");
  await expect(page.locator("#technical-app")).toBeVisible();
});
