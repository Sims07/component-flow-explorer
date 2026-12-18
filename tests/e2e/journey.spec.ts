import { expect, test } from "@playwright/test";
import { lineageMatrix } from "../fixtures/lineage";
test("home search, inspector trail and browser back preserve the selected flow and map zoom", async ({ page }) => {
  await page.goto("/");
  const home = page.locator("#journey-home"),
    input = page.locator("#discovery-query");
  await expect(page.locator("#technical-app .ds-views button:visible")).toHaveCount(4);
  await page.locator("#zoom-in").click();
  const zoom = await page.locator("#zoom-level").textContent();
  await home.click();
  await input.fill("dossiers    CONSULTATION");
  await page.locator("#discovery-results button").first().click();
  await expect(page.locator("#inspector h3").first()).toHaveText("Consultation");
  await page
    .locator("#inspector")
    .getByRole("button", { name: /Inspecter Portail/ })
    .click();
  await expect(page.locator("#trail")).toContainText("Portail");
  await page.locator("#journey-back").click();
  await expect(page.locator("#inspector h3").first()).toHaveText("Consultation");
  await page.goBack();
  await expect(input).toHaveValue("dossiers    CONSULTATION");
  await page.goBack();
  await expect(page.locator("#zoom-level")).toHaveText(zoom!);
  await expect(page.locator("#journey")).toBeHidden();
  await page.goForward();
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
  const card = home.getByRole("button", { name: "Ouvrir Explorer", exact: true });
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
  expect((await home.boundingBox())!.width).toBeGreaterThan(1380);
  await page.setViewportSize({ width: 1920, height: 1080 });
  const wide = (await search.boundingBox())!;
  expect(wide.x).toBeLessThan(34);
  expect(wide.x + wide.width).toBeGreaterThan(1885);
  const cardRow = (await home.locator("#discovery-workspaces").boundingBox())!;
  const metrics = (await home.locator("#discovery-stats").boundingBox())!;
  expect(cardRow.width).toBe(wide.width);
  expect(metrics.width).toBe(wide.width);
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

test("keeps three stable workspaces and contextual views across navigation and history", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Espaces de travail" });
  const title = page.locator("#workspace-title");
  const views = page.locator("#technical-app .ds-views button:visible");
  const labels = ["Explorer", "Analyser", "Composer"];
  const assertMenu = async (active: string | null) => {
    await expect(nav.getByRole("button")).toHaveText(labels);
    await expect(nav.locator('button[aria-pressed="true"]')).toHaveText(active ? [active] : []);
  };
  await assertMenu("Explorer");
  await expect(title).toHaveText("Cartographie");
  await expect(views).toHaveCount(4);
  await expect(page.locator("#trail")).toBeEmpty();
  expect(
    await nav.getByRole("button", { name: "Explorer" }).evaluate((node) => parseFloat(getComputedStyle(node).fontSize)),
  ).toBeGreaterThanOrEqual(17.9);
  await page.locator('[data-view="architecture"]').click();
  await expect(title).toHaveText("Architecture");
  await nav.getByRole("button", { name: "Composer" }).click();
  await assertMenu("Composer");
  await expect(page.locator("#studio-heading")).toBeVisible();
  await expect(page.locator("#journey")).toBeHidden();
  await expect(page.locator("#guided")).toBeHidden();
  await expect(page.locator("body > header").getByRole("button", { name: "Accueil", exact: true })).toBeVisible();
  await expect(title).toBeHidden();
  await nav.getByRole("button", { name: "Composer" }).click();
  await expect(page.locator("#studio-app")).toBeVisible();
  await page.locator("#journey-home").click();
  await assertMenu(null);
  await expect(page.locator("#studio-heading")).toBeHidden();
  await page.goBack();
  await assertMenu("Composer");
  await nav.getByRole("button", { name: "Explorer" }).click();
  await assertMenu("Explorer");
  await expect(title).toHaveText("Architecture");
  await nav.getByRole("button", { name: "Analyser" }).click();
  await assertMenu("Analyser");
  await expect(views).toHaveCount(6);
  await expect(title).toHaveText("Dépendances");
  await page.setViewportSize({ width: 390, height: 844 });
  await assertMenu("Analyser");
  expect(await nav.evaluate((node) => node.scrollWidth)).toBeLessThanOrEqual(
    await nav.evaluate((node) => node.clientWidth),
  );
  const header = page.locator("body > header");
  const height = (await header.boundingBox())!.height;
  await nav.getByRole("button", { name: "Composer" }).click();
  await assertMenu("Composer");
  expect((await header.boundingBox())!.height).toBe(height);
  await page.setViewportSize({ width: 320, height: 720 });
  expect(await nav.evaluate((node) => node.scrollWidth)).toBeLessThanOrEqual(
    await nav.evaluate((node) => node.clientWidth),
  );
  expect(await header.evaluate((node) => node.scrollWidth)).toBeLessThanOrEqual(320);
});

test("home and the contextual guide preserve native browser navigation on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const header = page.locator("body > header");
  const home = header.getByRole("button", { name: "Accueil", exact: true });
  const guideCard = page.locator("#guided");
  await expect(home.locator("svg")).toBeVisible();
  await expect(guideCard).toBeHidden();
  await home.click();
  await expect(home).toHaveAttribute("aria-pressed", "true");
  await expect(guideCard).toBeVisible();
  await expect(page.locator("#journey-controls")).toBeHidden();
  await guideCard.click();
  const panel = page.locator("#guide-panel");
  const controls = panel.getByRole("group", { name: "Historique de navigation" });
  await expect(controls).toBeVisible();
  await expect(header.getByRole("button", { name: "Explorer", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(home).toHaveAttribute("aria-pressed", "false");
  await panel.getByRole("button", { name: /Couplages synchrones/ }).click();
  await expect(panel.getByRole("heading", { name: "Couplages synchrones", exact: true })).toBeVisible();
  await controls.getByRole("button", { name: "Retour", exact: true }).click();
  await expect(panel.getByRole("heading", { name: "Explorer pas à pas", exact: true })).toBeVisible();
  await page.goForward();
  await expect(panel.getByRole("heading", { name: "Couplages synchrones", exact: true })).toBeVisible();
  await header.getByRole("button", { name: "Composer", exact: true }).click();
  await expect(page.locator("#journey-controls")).toBeHidden();
  await expect(page.locator("#studio-app")).toBeVisible();
  await page.goBack();
  await expect(panel.getByRole("heading", { name: "Couplages synchrones", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

for (const viewport of [
  { width: 1920, height: 1080 },
  { width: 1440, height: 900 },
]) {
  test(`desktop technical views keep scope and workspace stable at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    const file = page.locator("#file");
    await expect(file).toBeEnabled();
    await file.setInputFiles({
      name: "composants-fictifs.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("Nom;Appelant;Appelé\nRéférencer;Service - API;CL Hérité"),
    });
    const lineage = page.locator("#lineage-file");
    await expect(lineage).toBeEnabled();
    await lineage.setInputFiles({
      name: "patrimoines-fictifs.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(lineageMatrix.map((row) => row.join(";")).join("\n")),
    });
    const activeScope = page.getByRole("combobox", { name: "Périmètre" });
    await expect(activeScope).toHaveValue("lineage");
    await activeScope.selectOption("technical");
    const nav = page.locator("#technical-navigation");
    const scope = nav.getByRole("combobox", { name: "Périmètre" });
    const workspace = page.locator("#workspace");
    const measure = async () => {
      const row = (await nav.boundingBox())!;
      const picker = (await scope.boundingBox())!;
      const area = (await workspace.boundingBox())!;
      return [row.x, row.y, row.height, picker.x, picker.y, area.y].map(Math.round);
    };
    await expect(scope).toHaveValue("technical");
    await expect(page.locator("#technical-summary-slot #summary")).toBeVisible();
    const anchor = await measure();
    const select = async (label: string) => {
      const tab = nav.getByRole("button", { name: label, exact: true });
      await tab.click();
      await expect(tab).toHaveAttribute("aria-pressed", "true");
      await expect.poll(measure).toEqual(anchor);
    };
    await select("Architecture");
    await page
      .getByRole("group", { name: "Regroupement de l’architecture" })
      .getByRole("button", { name: "Patrimoine", exact: true })
      .click();
    await expect(page.locator("#technical-context #trail")).toContainText("Groupes visibles");
    await expect.poll(measure).toEqual(anchor);
    const inspector = page.getByRole("complementary", { name: "Inspecteur" });
    await inspector.getByRole("button", { name: /Dossiers ·/ }).click();
    await inspector.getByRole("button", { name: "Explorer les SSA", exact: true }).click();
    await expect(page.locator("#business-architecture-heading")).toContainText("Dossiers");
    await expect.poll(measure).toEqual(anchor);
    await select("Groupes");
    await select("Flux détaillés");
    await page.getByRole("button", { name: "Analyser", exact: true }).click();
    await select("Matrice DSM");
    await select("Middlewares");
    await select("Sécurité");
    await expect(page.getByRole("combobox", { name: "Périmètre" })).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
  });
}

test("uses segmented controls in Explorer, Analyser and Composer, including keyboard focus", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Espaces de travail" });
  await expect(nav).toHaveClass(/ds-segment/);
  const panels = page.getByRole("group", { name: "Panneaux", exact: true });
  await expect(panels).toHaveClass(/ds-segment/);
  await expect(page.locator("#graph-frame .ds-zoom")).toHaveCSS("border-top-width", "1px");
  await nav.getByRole("button", { name: "Analyser" }).click();
  await expect(page.locator('#technical-app .ds-views button[aria-pressed="true"]')).toHaveCSS(
    "background-color",
    "rgb(222, 237, 231)",
  );
  await nav.getByRole("button", { name: "Composer" }).click();
  const toolbar = page.locator(".studio-tools");
  const history = toolbar.getByRole("group", { name: "Historique du schéma" });
  await expect(history.getByRole("button", { name: "Annuler" })).toBeDisabled();
  const magnet = toolbar.getByRole("button", { name: "Magnétisme" });
  await expect(magnet).toHaveCSS("background-color", "rgb(222, 237, 231)");
  await magnet.focus();
  await magnet.press("Space");
  await expect(magnet).toHaveAttribute("aria-pressed", "false");
  await magnet.press("Space");
  await expect(magnet).toHaveAttribute("aria-pressed", "true");
  for (const width of [1920, 1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await toolbar.evaluate((node) => node.scrollWidth)).toBeLessThanOrEqual(
      await toolbar.evaluate((node) => node.clientWidth),
    );
  }
});
