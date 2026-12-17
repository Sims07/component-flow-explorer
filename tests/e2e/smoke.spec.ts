import { expect, test } from "@playwright/test";
import { HEADERS } from "../../src/flow-exploration/domain/flow-import";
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
  await expect(page.locator("#file")).toBeEnabled();
  await page.locator("#file").setInputFiles({
    name: "fictif.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(HEADERS.join(";") + "\n" + values.join(";")),
  });
  await expect(page.locator("#status")).toContainText("25/25");
  await expect(page.locator("#summary > div").nth(0)).toHaveText("2 composants");
  await expect(page.locator("#summary > div").nth(1)).toHaveText("1 flux");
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
  await expect(page.locator("#file")).toBeEnabled();
  await page.locator("#file").setInputFiles({
    name: "fictif.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: Buffer.from(workbookBytes()),
  });
  await expect(page.locator("#status")).toContainText("Echanges");
  await expect(page.locator("#summary")).toContainText("1 flux");
  await expect(page.locator("#file")).toBeEnabled();
  await page.locator("#file").setInputFiles({ name: "bad.csv", mimeType: "text/csv", buffer: Buffer.from("invalid") });
  const sources = page.locator("#sources-trigger");
  await expect(sources.getByText("!", { exact: true })).toBeVisible();
  await sources.click();
  await expect(page.getByRole("alert")).toContainText("Jeu précédent conservé");
  await expect(page.locator("#summary")).toContainText("1 flux");
  expect(external).toEqual([]);
});

test("large XLSX imports under the sealed CSP with a visible loading state", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      document.documentElement.dataset.cspViolation = event.violatedDirective;
    });
  });
  const policy = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content");
  expect(policy).toContain("worker-src blob:");
  expect(policy).toContain("connect-src 'none'");
  const workbook = workbookBytes(1500);
  expect(workbook.byteLength).toBeGreaterThan(320_000);
  await expect(page.locator("#file")).toBeEnabled();
  await page.locator("#file").setInputFiles({
    name: "large-fictif.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: Buffer.from(workbook),
  });
  await expect(page.getByRole("progressbar", { name: "Import en cours" })).toBeVisible();
  await expect(page.locator("#summary")).toContainText("1500 flux");
  await expect(page.locator("#status")).toContainText("Echanges");
  await expect(page.getByRole("progressbar", { name: "Import en cours" })).toBeHidden();
  await expect(page.locator("#file")).toBeEnabled();
  expect(await page.locator("html").getAttribute("data-csp-violation")).toBeNull();
});

test("large synthetic import opens grouped view and keeps DSM bounded", async ({ page }) => {
  await page.goto("/");
  const rows = Array.from({ length: 10_000 }, (_, i) => {
    const row = HEADERS.map(() => "");
    row[0] = "Flux fictif " + i;
    row[3] = "Composant " + (i % 2000);
    row[5] = "Composant " + ((i + 1 + Math.floor(i / 2000)) % 2000);
    row[10] = "S";
    return row.join(";");
  });
  const start = Date.now();
  await expect(page.locator("#file")).toBeEnabled();
  await page.locator("#file").setInputFiles({
    name: "stress-fictif.csv",
    mimeType: "text/csv",
    buffer: Buffer.from([HEADERS.join(";"), ...rows].join("\n")),
  });
  await expect(page.locator("#summary > div").nth(0)).toHaveText("2000 composants");
  await expect(page.locator("#summary > div").nth(1)).toHaveText("10000 flux");
  await expect(page.getByRole("button", { name: "Groupes", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Niveau de cartographie")).toBeVisible();
  console.info("Synthetic import + grouped rendering (ms):", Date.now() - start);
  const matrixStart = Date.now();
  await page.locator("#analyse-space").click();
  await page.getByRole("button", { name: "Matrice DSM" }).click();
  await page.getByLabel("Niveau DSM").selectOption("components");
  await expect(page.locator("#table tbody tr")).toHaveCount(20);
  await expect(page.locator("#table .ds-score-legend")).toBeVisible();
  const zero = page.locator('#table td[data-score="0"]').first();
  const one = page.locator('#table td[data-score="1"]').first();
  await expect(zero).toHaveCSS("background-color", "rgb(241, 245, 249)");
  await expect(one).toHaveCSS("background-color", "rgb(220, 252, 231)");
  await expect(page.locator("#table tbody tr").first().locator("td.ds-score")).toHaveCount(20);
  const firstHeading = await page.locator("#table thead th").nth(1).textContent();
  await page.getByLabel("Appelés", { exact: true }).selectOption("20");
  await expect(page.getByLabel("Appelés", { exact: true })).toHaveValue("20");
  await expect(page.locator("#table thead th").nth(1)).not.toHaveText(firstHeading ?? "");
  await expect(page.locator("#table tbody tr")).toHaveCount(20);
  await expect(page.locator("#table tfoot td").last()).toHaveText("10000");
  await page.getByRole("button", { name: "Aligner les axes" }).click();
  await expect(page.getByLabel("Appelés", { exact: true })).toHaveValue("0");
  await page.getByLabel("Aller à", { exact: true }).selectOption("name:Composant 1999");
  await expect(page.locator("#table .ds-matrix-anchor")).toHaveCount(2);
  await expect(page.locator("#table tbody tr").first().locator("td.ds-score")).toHaveCount(20);
  console.info("Synthetic paged DSM (ms):", Date.now() - matrixStart);
  await page.locator("#analyse-space").click();
  await page.getByRole("button", { name: "Cycles et métriques" }).click();
  await expect(page.locator("#table")).toContainText("2000 composant(s)");
});

test("navigates the workspace on a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: "Flux détaillés" }).click();
  await expect(page.locator("#view-title")).toHaveText("Flux détaillés");
  await expect(page.locator("#table")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole("button", { name: "Inspecteur" }).click();
  await expect(page.locator("#inspector")).toBeHidden();
});

test("sorts metrics using the keyboard and keeps component navigation available", async ({ page }) => {
  await page.goto("/");
  await page.locator("#analyse-space").click();
  await page.getByRole("button", { name: "Cycles et métriques" }).click();
  const metrics = page.getByRole("table", { name: "Composants · 5/5" });
  const heading = metrics.getByRole("columnheader", { name: "Sortants" });
  const button = heading.getByRole("button");
  await button.focus();
  await button.press("Enter");
  await expect(heading).toHaveAttribute("aria-sort", "descending");
  await expect(metrics.locator("tbody tr").first()).toContainText("Dossiers");
  await button.press("Space");
  await expect(heading).toHaveAttribute("aria-sort", "ascending");
  await expect(button).toBeFocused();
  await expect(metrics.locator("tbody tr").first()).toContainText("Référentiel");
  await metrics.getByRole("button", { name: "Référentiel" }).click();
  await expect(page.locator("#focus-controls")).toBeVisible();
});

test("compact desktop controls and independent panels free space for the graph", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const graph = page.locator("#graph");
  const original = (await graph.boundingBox())!.width;
  const filters = page.getByRole("button", { name: "Filtres", exact: true });
  const inspector = page.getByRole("button", { name: "Inspecteur", exact: true });
  await filters.click();
  await expect(page.locator("#search-panel")).toBeHidden();
  await inspector.click();
  await expect(page.locator("#inspector")).toBeHidden();
  await expect.poll(async () => (await graph.boundingBox())!.width).toBeGreaterThan(original);
  await filters.click();
  await expect(page.locator("#search-panel")).toBeVisible();
  await page.getByText("Largeur des panneaux", { exact: true }).click();
  await page.locator("#filter-width").selectOption("wide");
  await expect(page.locator("#workspace")).toHaveAttribute("data-filter-width", "wide");
  await expect(page.locator("#zoom-level")).toHaveText(/\d+ %/);
  const height = (await page.locator("#fit").boundingBox())!.height;
  expect(height).toBeLessThan(44);
  await page.getByRole("button", { name: "Flux détaillés" }).click();
  await page.locator("#table button").first().click();
  await expect(page.locator("#inspector")).toBeVisible();
});

test("zooms quickly with the wheel, supports precision and navigates the overview", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "Groupes", exact: true }).click();
  await page.getByLabel("Disposition").selectOption("grid");
  await expect(page.getByLabel("Disposition")).toHaveValue("grid");
  await page.getByRole("button", { name: "Cartographie", exact: true }).click();
  const graph = page.locator("#graph");
  const zoom = page.locator("#zoom-level");
  const level = async () => Number.parseInt((await zoom.textContent()) ?? "0", 10);
  await graph.hover();
  await page.mouse.wheel(0, 100);
  await expect.poll(level).toBeLessThan(400);
  const start = await level();
  await page.mouse.wheel(0, -40);
  await expect.poll(level).toBeGreaterThan(start);
  const fast = await level();
  await page.mouse.wheel(0, 40);
  await expect.poll(level).toBeLessThan(fast);
  const preciseStart = await level();
  await page.keyboard.down("Shift");
  await page.mouse.wheel(0, -40);
  await page.keyboard.up("Shift");
  await expect.poll(level).toBeGreaterThan(preciseStart);
  expect((await level()) / preciseStart).toBeLessThan(fast / start);
  await page.getByRole("button", { name: "Mini-carte : recentrer la vue" }).click();
  await expect(zoom).toBeVisible();
  await page.getByRole("button", { name: "Flux détaillés" }).click();
  await expect(page.locator("#minimap")).toBeHidden();
});

test("explores a DSM cell with keyboard, totals and exchange selection", async ({ page }) => {
  await page.goto("/");
  await page.locator("#analyse-space").click();
  await page.getByRole("button", { name: "Matrice DSM" }).click();
  await page.getByLabel("Niveau DSM").selectOption("components");
  await page.getByLabel("Ordre des axes").selectOption("name");
  const cell = page.getByRole("button", { name: "Portail - Front → Dossiers - Composant : 1 flux · Cycle structurel" });
  await cell.focus();
  await cell.press("Enter");
  const inspector = page.getByRole("complementary", { name: "Inspecteur" });
  await expect(inspector).toContainText("1 flux dans cette cellule DSM");
  await inspector.getByRole("button", { name: "Consultation" }).click();
  await expect(inspector).toContainText("CF Référencé");
  await inspector.getByRole("button", { name: "Retour aux flux de la cellule" }).click();
  await expect(inspector.getByRole("button", { name: "Consultation" })).toBeVisible();
  await page.getByLabel("Type de flux").selectOption("asynchronous");
  await expect(cell).toHaveCount(0);
  await expect(page.locator("#table tfoot td").last()).toHaveText("3");
  await expect(inspector).not.toContainText("1 flux dans cette cellule DSM");
});

test("architecture mode recognizes component kinds and keeps imported topic directions around an EIP", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      document.documentElement.dataset.cspViolation = event.violatedDirective;
    });
  });
  const diagram = [
    ["Consulte", "FrontPortail - Module", "CommandesBFF - Module"],
    ["Interroge", "CommandesBFF - Module", "CommandesApi - Module"],
    ["Initie", "CommandesApi - Module", "OrdersTopic - Module"],
    ["Consomme", "OrdersTopic - Module", "EIP_Routeur - Module"],
    ["Produit", "EIP_Routeur - Module", "ValidatedTopic - Module"],
    ["Archive", "CommandesApi - Module", "Commandes_BDD - Module"],
  ];
  const rows = diagram.map(([name, origin, destination]) => {
    const row = HEADERS.map(() => "");
    row[0] = name!;
    row[3] = origin!;
    row[5] = destination!;
    row[10] = name === "Consulte" ? "S" : "A";
    return row.join(";");
  });
  await expect(page.locator("#file")).toBeEnabled();
  await page.locator("#file").setInputFiles({
    name: "architecture-fictive.csv",
    mimeType: "text/csv",
    buffer: Buffer.from([HEADERS.join(";"), ...rows].join("\n")),
  });
  await expect(page.locator("#summary")).toContainText("7 composants");
  await expect(page.locator("#legend")).toContainText("Topic : cylindre horizontal");
  await expect(page.locator("#legend")).toContainText("BDD : cylindre vertical");
  await expect(page.locator("#legend")).toContainText("EIP : hexagone");
  await expect(page.locator("#legend")).toContainText("fronts → BFF → AM Gateway → API/services");
  await page.getByLabel("Disposition").selectOption("architecture");
  await page.locator("#analyse-space").click();
  await page.getByRole("button", { name: "Cycles et métriques" }).click();
  const inspector = page.getByRole("complementary", { name: "Inspecteur" });
  await page.getByRole("button", { name: "CommandesBFF - Module", exact: true }).click();
  await expect(inspector.getByRole("heading", { name: "CommandesBFF - Module" })).toBeVisible();
  await expect(inspector.locator("dt", { hasText: "Type de composant" }).locator("+ dd")).toHaveText(
    "Backend for Frontend (BFF)",
  );
  await page.locator("#analyse-space").click();
  await page.getByRole("button", { name: "Cycles et métriques" }).click();
  await page.getByRole("button", { name: "EIP_Routeur - Module", exact: true }).click();
  await expect(inspector.getByRole("heading", { name: "EIP_Routeur - Module" })).toBeVisible();
  await expect(inspector.locator("dt", { hasText: "Flux consommés depuis un topic" }).locator("+ dd")).toHaveText("1");
  await expect(inspector.locator("dt", { hasText: "Flux produits vers un topic" }).locator("+ dd")).toHaveText("1");
  await inspector.getByLabel("Type de composant (session)").selectOption("Autre");
  await expect(inspector.getByText("Flux consommés depuis un topic")).toHaveCount(0);
  await inspector.getByLabel("Type de composant (session)").selectOption("");
  await expect(inspector.getByText("Flux consommés depuis un topic")).toBeVisible();
  expect(await page.locator("html").getAttribute("data-csp-violation")).toBeNull();
});
