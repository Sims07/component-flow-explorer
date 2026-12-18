import { expect, test } from "@playwright/test";

test("the Carnet overview centers statistics and gives the architecture map the first column", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto("/");
  await expect(page.locator("#file")).toBeEnabled();
  await page.locator("#file").setInputFiles({
    name: "portail-fictif.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      [
        "Nom;Appelant;Appelé",
        "Consulte;Client;Portail - Front",
        "Transmet;Portail - Front;Portail - BFF",
        "Recherche;Portail - BFF;Dossiers - API",
        "Stocke;Dossiers - API;Dossiers - BDD",
      ].join("\n"),
    ),
  });
  const stats = page.locator("#summary");
  await expect(stats).toContainText("5 composants");
  await page.getByRole("button", { name: "Architecture", exact: true }).click();
  await expect(stats.locator(":scope > div")).toHaveText(["5 composants", "4 flux", "5 couches"]);
  await expect(stats.locator("strong").first()).toHaveCSS("text-align", "center");
  const scope = page.getByRole("combobox", { name: "Périmètre", exact: true });
  const bar = page.locator("#technical-navigation");
  const barBox = (await bar.boundingBox())!;
  const scopeBox = (await scope.boundingBox())!;
  const tabsBox = (await bar.getByRole("navigation", { name: "Vues" }).boundingBox())!;
  const workspaceBox = (await page.locator("#workspace").boundingBox())!;
  const statsBox = (await stats.boundingBox())!;
  expect(scopeBox.x).toBeGreaterThan(tabsBox.x + tabsBox.width);
  expect(Math.abs(scopeBox.y + scopeBox.height / 2 - barBox.y - barBox.height / 2)).toBeLessThan(12);
  expect(statsBox.y).toBeGreaterThanOrEqual(workspaceBox.y + workspaceBox.height);
  await expect(page.locator("#view-title")).toHaveText("Carte des flux");
  await expect(page.getByRole("heading", { name: "Carte des flux" })).toBeHidden();
  await expect(page.getByRole("heading", { name: "Architecture par couches" })).toHaveCount(0);
  const map = page.locator("#graph");
  const lanes = map.locator(".architecture-lane");
  await expect(lanes).toHaveText(["Acteurs", "Front", "BFF", "API et services", "Données"]);
  const filters = page.getByRole("group", { name: "Types affichés" });
  const inspector = page.getByRole("complementary", { name: "Inspecteur" });
  expect((await filters.boundingBox())!.x).toBeGreaterThan((await map.boundingBox())!.x);
  expect((await inspector.boundingBox())!.y).toBeLessThan((await filters.boundingBox())!.y);
  await expect(page.locator("#search-panel")).toBeHidden();
  await page.getByRole("button", { name: "Filtres", exact: true }).click();
  await expect(page.locator("#search-panel")).toBeVisible();
  await filters.getByRole("checkbox", { name: "Bases de données (1)", exact: true }).uncheck();
  await expect(stats).toContainText("4 couches");
  await expect(lanes).toHaveCount(4);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(stats).toBeVisible();
  await expect(filters).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("switches the architecture edge tracing without moving the viewport", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto("/");
  await expect(page.locator("#file")).toBeEnabled();
  await page.locator("#file").setInputFiles({
    name: "liaisons-fictives.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      [
        "Nom;Appelant;Appelé",
        "Consulte;Client;Portail - Front",
        "Recherche;Portail - Front;Dossiers - API",
        "Classe;Portail - Front;Archives - API",
      ].join("\n"),
    ),
  });
  await expect(page.locator("#summary")).toContainText("4 composants");
  await page.getByRole("button", { name: "Architecture", exact: true }).click();
  await expect(page.locator("#graph .architecture-lane")).toHaveCount(3);
  const display = page.getByRole("button", { name: "Affichage", exact: true });
  const routing = page.getByRole("combobox", { name: "Tracé des flux" });
  await expect(routing).toBeHidden();
  await expect(page.locator("#edge-routing")).toHaveValue("direct");
  await page.getByRole("button", { name: "Agrandir", exact: true }).click();
  const zoom = await page.locator("#zoom-level").innerText();
  // Compare the gap containing the two links, not browser-dependent text rasterization.
  const linkMask = () =>
    page.locator('#graph canvas[data-id$="-node"]').evaluate((canvas: HTMLCanvasElement) => {
      const y = Math.floor(canvas.height * 0.34);
      const h = Math.floor(canvas.height * 0.21);
      const { data } = canvas.getContext("2d")!.getImageData(0, y, canvas.width, h);
      let mask = "";
      for (let row = 0; row < h; row += 3)
        for (let x = 0; x < canvas.width; x += 3) mask += data[(row * canvas.width + x) * 4 + 3]! > 100 ? "1" : "0";
      return mask;
    });
  await page.locator("#graph").evaluate(() => new Promise(requestAnimationFrame));
  const direct = await linkMask();
  const changedSamples = async () => {
    const next = await linkMask();
    return Array.from(next).filter((value, i) => value !== direct[i]).length;
  };
  const frame = page.locator("#graph");
  const before = (await frame.boundingBox())!;
  await display.click();
  expect((await frame.boundingBox())!.y).toBe(before.y);
  await routing.selectOption("orthogonal");
  await expect.poll(changedSamples).toBeGreaterThan(30);
  await expect(page.locator("#zoom-level")).toHaveText(zoom);
  await routing.selectOption("direct");
  await expect.poll(changedSamples).toBeLessThan(5);
  await routing.press("Escape");
  await expect(display).toBeFocused();
  await expect(routing).toBeHidden();
  const toolbar = page.getByRole("region", { name: "Commandes de la carte d’architecture" });
  const primary = [
    toolbar.getByRole("group", { name: "Regroupement de l’architecture" }),
    toolbar.getByRole("searchbox", { name: "Nom du composant" }),
    toolbar.getByRole("button", { name: "Filtres", exact: true }),
    toolbar.getByRole("checkbox", { name: "Mode focus" }),
    display,
    toolbar.getByRole("button", { name: "Inspecteur", exact: true }),
  ];
  for (const width of [1440, 1920]) {
    await page.setViewportSize({ width, height: 900 });
    const bounds = await Promise.all(primary.map((control) => control.boundingBox()));
    const centers = bounds.map((box) => box!.y + box!.height / 2);
    expect(Math.max(...centers) - Math.min(...centers)).toBeLessThan(4);
    const top = (await frame.boundingBox())!.y;
    await primary[2]!.click();
    await expect(page.locator("#search-panel")).toBeVisible();
    expect((await frame.boundingBox())!.y).toBe(top);
    await primary[2]!.click();
    await primary[5]!.click();
    expect((await frame.boundingBox())!.y).toBe(top);
    await primary[5]!.click();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(display).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("keeps a light desktop canvas and ranks only the visible technical flows", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect(page.locator("html")).toHaveCSS("color-scheme", "light");
  await expect(page.locator("#edge-routing")).toHaveValue("curved");
  await expect(page.locator("#graph")).toBeVisible();
  expect((await page.locator("#graph").boundingBox())!.y).toBeLessThan(260);
  await page.locator("#analyse-space").click();
  await expect(page.locator("#summary.ds-kpis strong")).toHaveCount(5);
  const top = page.locator(".ds-ranking button").first();
  await expect(top).toContainText("4 flux");
  await expect(page.locator("#trail")).not.toContainText("Composants les plus connectés");
  await page.locator("#search").fill("Consultation");
  await expect(top).toContainText("1 flux");
  await top.click();
  await expect(page.locator("#inspector h3").first()).toBeVisible();
  await page.locator("#explore-space").click();
  await expect(page.locator(".ds-ranking")).toHaveCount(0);
});

test("the horizontal map keeps adjacent exchanges and the inspector visible in Full HD", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/");
  await expect(page.locator("#file")).toBeEnabled();
  await page.locator("#file").setInputFiles({
    name: "commerce.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Nom;Appelant;Appelé;Type d'échange (A/S)\nConsulter;Portail - Front;Commandes - API;S\nRéserver;Commandes - API;Stocks - API;A",
    ),
  });
  const columns = page.locator("#graph .flow-column");
  await expect(columns).toHaveCount(3);
  const graph = page.locator("#graph");
  const area = (await graph.boundingBox())!;
  expect(area.height).toBeGreaterThanOrEqual(930);
  expect(area.height + area.y).toBeLessThanOrEqual(1080);
  const middle = (await columns.nth(1).boundingBox())!;
  const bar = (await page.locator(".map-tools").boundingBox())!;
  expect(middle.y).toBeGreaterThanOrEqual(bar.y + bar.height);
  await page.mouse.click(middle.x + middle.width / 2, middle.y + middle.height / 2);
  const inspector = page.locator("#inspector");
  await expect(inspector.locator("h3").first()).toHaveText("Commandes - API");
  await expect(inspector.locator(".ds-directions strong")).toHaveText(["1", "1"]);
  await expect(inspector.locator(".ds-relations button")).toHaveCount(2);
  await expect(inspector.locator('[data-exchange="asynchronous"]')).toContainText("Stocks");
  await expect(inspector.locator(".ds-explore")).toBeInViewport();
  await page.locator("#layout").selectOption("architecture");
  await expect(columns).toHaveCount(0);
  await page.locator("#layout").selectOption("columns");
  await expect(columns).toHaveCount(3);
  await expect(inspector.locator("h3").first()).toHaveText("Commandes - API");
  await page.setViewportSize({ width: 1440, height: 900 });
  const context = page.locator("#technical-context #journey");
  await expect(context).toBeVisible();
  await expect(page.locator("#technical-navigation #journey-controls")).toBeVisible();
  const bounds = (await page.locator("#workspace").boundingBox())!;
  const journey = (await context.boundingBox())!;
  expect(journey.y).toBeGreaterThanOrEqual(bounds.y);
  expect(journey.x + journey.width).toBeLessThanOrEqual(bounds.x + bounds.width + 1);
  expect((await graph.boundingBox())!.height).toBeGreaterThanOrEqual(720);
});

test("double-click follows the outgoing chain in focus without removing the security filter", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const file = page.locator("#file");
  await file.setInputFiles({
    name: "chemin-fictif.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      [
        "Nom;Appelant;Appelé;Niveau de Sécurité",
        "Premier flux;Portail - Front;Relais - API;C3",
        "Deuxième flux;Relais - API;Dossiers - API;C3",
        "Flux non visible;Relais - API;Archives - API;C2",
        "Fin masquée;Dossiers - API;Stockage - BDD;C2",
      ].join("\n"),
    ),
  });
  const filter = page.getByRole("combobox", { name: "Niveau de Sécurité", exact: true });
  await page.locator("#details summary").click();
  await filter.selectOption("v:C3");
  const columns = page.locator("#graph .flow-column");
  await expect(columns).toHaveCount(3);
  const middle = (await columns.nth(1).boundingBox())!;
  const zoom = await page.locator("#zoom-level").innerText();
  await page.mouse.dblclick(middle.x + middle.width / 2, middle.y + middle.height / 2);
  const inspector = page.getByRole("complementary", { name: "Inspecteur" });
  await expect(inspector.getByRole("heading", { name: "Relais - API" })).toBeVisible();
  await expect(inspector).toContainText("1 flux sortant déplié");
  await expect(inspector).toContainText("masqués par les filtres");
  await expect(page.locator("#zoom-level")).toHaveText(zoom);
  await expect(filter).toHaveValue("v:C3");
  await expect(inspector.getByRole("button", { name: /Deuxième flux/ })).toBeVisible();
  await inspector.getByRole("button", { name: /Deuxième flux/ }).click();
  await inspector.getByRole("button", { name: "Inspecter Dossiers - API" }).click();
  await inspector.getByRole("button", { name: "Voir les flux suivants" }).press("Enter");
  await expect(inspector).toContainText("Flux sortants masqués par les filtres ou le périmètre");
  await expect(inspector.getByRole("button", { name: "Effacer le chemin" })).toBeVisible();
  await inspector.getByRole("button", { name: "Effacer le chemin" }).click();
  await expect(inspector.getByRole("button", { name: "Effacer le chemin" })).toBeHidden();
  await page.getByLabel("Mode focus").uncheck();
  await expect(inspector.getByRole("button", { name: "Voir les flux suivants" })).toBeHidden();
  await expect(filter).toHaveValue("v:C3");
});
