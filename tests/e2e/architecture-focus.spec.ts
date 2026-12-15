import { expect, test } from "@playwright/test";
import { architectureKindFill } from "../../src/flow-exploration/adapters/cytoscape-renderer";
import type { ComponentKind } from "../../src/flow-exploration/domain/component-kind";
import { HEADERS } from "../../src/flow-exploration/domain/flow-import";

test("clicking an architecture node highlights its distant caller but not its outgoing flow", async ({ page }) => {
  await page.goto("/");
  const fixture = [
    ["Portail - Module", "Service commandes - Module"],
    ["Service commandes - Module", "Commandes_BDD - Module"],
    ["Commandes_BDD - Module", "SortieTopic - Module"],
  ];
  const rows = fixture.map(([source, target], index) => {
    const row = HEADERS.map(() => "");
    row[0] = "Flux fictif " + index;
    row[3] = source!;
    row[5] = target!;
    return row.join(";");
  });
  await expect(page.locator("#file")).toBeEnabled();
  await page.locator("#file").setInputFiles({
    name: "appels-fictifs.csv",
    mimeType: "text/csv",
    buffer: Buffer.from([HEADERS.join(";"), ...rows].join("\n")),
  });
  await expect(page.locator("#summary")).toContainText("4 composants");
  await page.getByRole("button", { name: "Architecture", exact: true }).click();
  await expect(page.locator("#graph-layout-status")).toHaveText("Disposition appliquée.");
  const canvas = page.locator('#graph canvas[data-id$="-node"]');
  await canvas.scrollIntoViewIfNeeded();
  // Read only the opaque body of a rendered type, not anti-aliased edges/text.
  // Distinct fixture types have distinct fill colors; all links are neutral gray.
  async function findNode(kind: ComponentKind) {
    return canvas.evaluate((surface: HTMLCanvasElement, color) => {
      const expected = color
        .slice(1)
        .match(/../g)!
        .map((channel) => Number.parseInt(channel, 16));
      const { width, height } = surface;
      const buffer = surface.getContext("2d")!.getImageData(0, 0, width, height).data;
      let minX = width;
      let maxX = -1;
      let minY = height;
      let maxY = -1;
      for (let i = 0; i < buffer.length; i += 4) {
        if (buffer[i + 3]! < 248 || expected.some((channel, index) => Math.abs(buffer[i + index]! - channel) > 2))
          continue;
        const x = (i / 4) % width;
        const y = Math.floor(i / 4 / width);
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
      return maxX < 0
        ? null
        : {
            x: ((minX + maxX) * surface.clientWidth) / (2 * width),
            y: ((minY + maxY) * surface.clientHeight) / (2 * height),
          };
    }, architectureKindFill(kind));
  }

  await expect.poll(() => findNode("front")).not.toBeNull();
  await expect.poll(() => findNode("topic")).not.toBeNull();
  const target = await findNode("database");
  expect(target).not.toBeNull();
  const bounds = await canvas.boundingBox();
  expect(bounds).not.toBeNull();
  await page.mouse.click(bounds!.x + target!.x, bounds!.y + target!.y);
  await expect(
    page.getByRole("complementary", { name: "Inspecteur" }).getByRole("heading", {
      name: "Commandes_BDD - Module",
    }),
  ).toBeVisible();
  await expect.poll(() => findNode("topic")).toBeNull();
  await expect.poll(() => findNode("front")).not.toBeNull();
  await page.getByLabel("Mode focus").uncheck();
  await expect.poll(() => findNode("topic")).not.toBeNull();
});

test("the Architecture tab filters components and incident links without changing Cartographie", async ({ page }) => {
  await page.goto("/");
  const chain = [
    ["Portail - Module", "PortailBFF - Module"],
    ["PortailBFF - Module", "Service commandes - Module"],
    ["Service commandes - Module", "BatchArchive - Module"],
    ["BatchArchive - Module", "Archives_BDD - Module"],
    ["Service commandes - Module", "EIP_Routeur - Module"],
  ];
  const rows = chain.map(([source, destination], index) => {
    const row = HEADERS.map(() => "");
    row[0] = "Flux fictif " + index;
    row[3] = source!;
    row[5] = destination!;
    return row.join(";");
  });
  await expect(page.locator("#file")).toBeEnabled();
  await page.locator("#file").setInputFiles({
    name: "architecture-types-fictifs.csv",
    mimeType: "text/csv",
    buffer: Buffer.from([HEADERS.join(";"), ...rows].join("\n")),
  });
  const stats = page.locator("#summary");
  await expect(stats).toContainText("6 composants");
  const architecture = page.getByRole("button", { name: "Architecture", exact: true });
  await architecture.click();
  const types = page.getByRole("group", { name: "Types affichés" });
  await expect(types).toBeVisible();
  await expect(page.getByLabel("Disposition")).toBeHidden();
  await expect(types.getByRole("checkbox", { name: "BFF (1)", exact: true })).toBeChecked();
  await expect(types.getByRole("checkbox", { name: "EIP (1)", exact: true })).toBeChecked();
  await expect(types.getByRole("checkbox", { name: "Fronts (1)", exact: true })).toBeChecked();
  await expect(types.getByRole("checkbox", { name: "Topics (0)", exact: true })).toBeChecked();
  await types.getByRole("checkbox", { name: "BFF (1)", exact: true }).uncheck();
  await expect(stats).toContainText("5 composants");
  await expect(stats).toContainText("3 flux");
  await types.getByRole("checkbox", { name: "Batchs (1)", exact: true }).uncheck();
  await expect(stats).toContainText("4 composants");
  await expect(stats).toContainText("1 flux");
  await types.getByRole("checkbox", { name: "Bases de données (1)", exact: true }).uncheck();
  await expect(stats).toContainText("3 composants");
  await page.getByRole("button", { name: "Cartographie", exact: true }).click();
  await expect(types).toBeHidden();
  await expect(stats).toContainText("6 composants");
  await expect(stats).toContainText("5 flux");
  await architecture.click();
  await expect(stats).toContainText("3 composants");
  await expect(types.getByRole("checkbox", { name: "BFF (1)", exact: true })).not.toBeChecked();
});

test("Architecture detects and filters caller and callee actors independently", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const csv = [
    "Nom;Appelant;Nom technique Appelant;Appelé;Nom technique Appelé",
    "Demande;Gestionnaire;agent01;Portail - Front;front01",
    "Retour;Portail - Front;front01;Ext_SI-Partenaire;ext01",
  ].join("\n");
  await expect(page.locator("#file")).toBeEnabled();
  await page.locator("#file").setInputFiles({
    name: "acteurs-fictifs.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });
  const stats = page.locator("#summary");
  await expect(stats).toContainText("3 composants");
  await page.getByRole("button", { name: "Architecture", exact: true }).click();
  const types = page.getByRole("group", { name: "Types affichés" });
  const external = types.getByRole("checkbox", { name: "Acteurs externes (1)", exact: true });
  const symbols = types.locator("label > img");
  await expect(symbols).toHaveCount(12);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await expect
    .poll(() =>
      symbols.evaluateAll((images) =>
        images.every((image) => image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0),
      ),
    )
    .toBe(true);
  const legendActor = types.locator("label").filter({ hasText: "Acteurs (1)" }).locator("img");
  const actorIcon = await legendActor.getAttribute("src");
  expect(decodeURIComponent(actorIcon ?? "")).toMatch(/<circle[^>]*>.*<path/);

  // The graph uses the same colored silhouette: both the head and separated feet are rendered.
  const canvas = page.locator('#graph canvas[data-id$="-node"]');
  const cssColor = /fill="(#[0-9a-f]{6})"/i.exec(decodeURIComponent(actorIcon ?? ""))?.[1];
  expect(cssColor).toBeDefined();
  await expect
    .poll(() =>
      canvas.evaluate((surface: HTMLCanvasElement, hex) => {
        const channels = hex!
          .slice(1)
          .match(/../g)!
          .map((channel) => Number.parseInt(channel, 16));
        const { width, height } = surface;
        const rgba = surface.getContext("2d")!.getImageData(0, 0, width, height).data;
        let minY = height;
        let maxY = -1;
        for (let i = 0; i < rgba.length; i += 4) {
          if (rgba[i + 3]! < 240 || channels.some((channel, index) => Math.abs(rgba[i + index]! - channel) > 2))
            continue;
          const y = Math.floor(i / 4 / width);
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
        }
        if (maxY <= minY) return false;
        const y = Math.floor(minY + (maxY - minY) * 0.85);
        let groups = 0;
        let wasMatch = false;
        for (let x = 0; x < width; x++) {
          const i = (y * width + x) * 4;
          const match =
            rgba[i + 3]! >= 240 && channels.every((channel, index) => Math.abs(rgba[i + index]! - channel) <= 2);
          if (match && !wasMatch) groups++;
          wasMatch = match;
        }
        return groups >= 2;
      }, cssColor),
    )
    .toBe(true);
  await external.uncheck();
  await expect(stats).toContainText("2 composants");
  await expect(stats).toContainText("1 flux");
  await types.getByRole("checkbox", { name: "Acteurs (1)", exact: true }).uncheck();
  await expect(stats).toContainText("1 composant");
  await expect(stats).toContainText("0 flux");
  await external.check();
  await expect(stats).toContainText("2 composants");
  await expect(stats).toContainText("1 flux");
});

test("Architecture can hide a Gravity AM Gateway and only its incident flows", async ({ page }) => {
  await page.goto("/");
  const csv = [
    "Nom;Appelant;Appelé",
    "Authentifie;Portail - Front;Gravity AM Gateway",
    "Autorise;Gravity AM Gateway;Commandes - API",
    "Enregistre;Commandes - API;Historique - BDD",
  ].join("\n");
  await expect(page.locator("#file")).toBeEnabled();
  await page.locator("#file").setInputFiles({
    name: "passerelle-fictive.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });
  const stats = page.locator("#summary");
  await expect(stats).toContainText("4 composants");
  await page.getByRole("button", { name: "Architecture", exact: true }).click();
  const legend = page.getByRole("group", { name: "Types affichés" });
  const gateway = legend.getByRole("checkbox", { name: "AM Gateway (1)", exact: true });
  await expect(gateway).toBeChecked();
  await expect(legend.getByRole("checkbox", { name: "Acteurs (0)", exact: true })).toBeChecked();
  await gateway.uncheck();
  await expect(stats).toContainText("3 composants");
  await expect(stats).toContainText("1 flux");
  await expect(gateway).not.toBeChecked();
  await gateway.check();
  await expect(stats).toContainText("3 flux");
});

test("Architecture counts DESIR as ESB and hides only its incident flows", async ({ page }) => {
  await page.goto("/");
  const csv = [
    "Nom;Appelant;Nom technique Appelant;Appelé;Nom technique Appelé",
    "Route;DEMO_SI--Portail Front;front-fictif;DEMO_DESIR--Bus;bus-fictif",
    "Transmet;DEMO_DESIR--Bus;bus-fictif;DEMO_SI--API Commandes;api-fictif",
    "Stocke;DEMO_SI--API Commandes;api-fictif;DEMO_SI--BDD Archives;bdd-fictif",
    "Réconcilie;DEMO_SI--Batch Nuit;batch-fictif;DEMO_SI--API Commandes;api-fictif",
  ].join("\n");
  await expect(page.locator("#file")).toBeEnabled();
  await page.locator("#file").setInputFiles({
    name: "bus-fictifs.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });
  const totals = page.locator("#summary");
  await expect(totals).toContainText("5 composants");
  await page.getByRole("button", { name: "Architecture", exact: true }).click();
  const legend = page.getByRole("group", { name: "Types affichés" });
  const bus = legend.getByRole("checkbox", { name: "DESIR (ESB) (1)", exact: true });
  await expect(bus).toBeChecked();
  const icon = legend.locator("label").filter({ hasText: "DESIR (ESB)" }).locator("img");
  expect(decodeURIComponent((await icon.getAttribute("src")) ?? "")).toContain("M18 29H35");
  const lanes = page.locator("#graph .architecture-lane");
  await expect(lanes).toHaveText(["Front", "API et services", "Données"]);
  const batchColumn = page.locator('#graph .architecture-zone[data-zone="batch"]');
  await expect(batchColumn).toHaveText("Batchs");
  const internal = page.locator('#graph .architecture-zone[data-zone="internal"]');
  expect((await batchColumn.boundingBox())!.x).toBeGreaterThan((await internal.boundingBox())!.x);
  const boundary = page.locator('#graph .architecture-zone[data-zone="boundary"]');
  expect((await batchColumn.boundingBox())!.x).toBeLessThan((await boundary.boundingBox())!.x);
  await expect(totals).toContainText("4 flux");
  await legend.getByRole("checkbox", { name: "Batchs (1)", exact: true }).uncheck();
  await expect(batchColumn).toHaveCount(0);
  await expect(totals).toContainText("3 flux");
  await bus.uncheck();
  await expect(totals).toContainText("3 composants");
  await expect(totals).toContainText("1 flux");
  await page.getByRole("button", { name: "Cartographie", exact: true }).click();
  await expect(totals).toContainText("5 composants");
  await expect(totals).toContainText("4 flux");
});

test("a clipped technical node label is readable on hover without opening the inspector", async ({ page }) => {
  await page.goto("/");
  const name = "BDD Référentiel historique des commandes de démonstration - sauvegardes trimestrielles";
  const csv = ["Nom;Appelant;Appelé", "Lit;Service - API;" + name].join("\n");
  const input = page.locator("#file");
  await expect(input).toBeEnabled();
  await input.setInputFiles({ name: "libelle-long-fictif.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await expect(page.locator("#summary")).toContainText("2 composants");
  await page.getByRole("button", { name: "Architecture", exact: true }).click();
  await expect(page.locator("#graph-layout-status")).toHaveText("Disposition appliquée.");
  const canvas = page.locator('#graph canvas[data-id$="-node"]');
  await canvas.scrollIntoViewIfNeeded();
  const findDatabase = () =>
    canvas.evaluate((surface: HTMLCanvasElement, hex) => {
      const expected = hex
        .slice(1)
        .match(/../g)!
        .map((value) => Number.parseInt(value, 16));
      const { width, height } = surface;
      const rgba = surface.getContext("2d")!.getImageData(0, 0, width, height).data;
      let count = 0,
        totalX = 0,
        totalY = 0;
      for (let i = 0; i < rgba.length; i += 4) {
        if (rgba[i + 3]! < 248 || expected.some((value, j) => Math.abs(rgba[i + j]! - value) > 2)) continue;
        count++;
        totalX += (i / 4) % width;
        totalY += Math.floor(i / 4 / width);
      }
      return count
        ? { x: (totalX / count / width) * surface.clientWidth, y: (totalY / count / height) * surface.clientHeight }
        : null;
    }, architectureKindFill("database"));
  await expect.poll(findDatabase).not.toBeNull();
  const position = (await findDatabase())!;
  const bounds = (await canvas.boundingBox())!;
  await page.mouse.move(bounds.x + position.x, bounds.y + position.y);
  const tooltip = page.getByRole("tooltip");
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toHaveText(name);
  await page.keyboard.press("Escape");
  await expect(tooltip).toBeHidden();
  await page.mouse.click(bounds.x + position.x, bounds.y + position.y);
  await expect(page.getByRole("complementary", { name: "Inspecteur" }).getByRole("heading", { name })).toBeVisible();
});

test("separates the exchanges boundary and the external SI only in Architecture", async ({ page }) => {
  await page.goto("/");
  const csv = [
    "Nom;Appelant;Appelé",
    "Route;Commande - API;DESIR - Bus",
    "Envoi;DESIR - Bus;Ext_SI-Partenaire",
    "Retour direct;Ext_SI-Partenaire;Commande - API",
    "Mappe;Commande - API;Traitement - EIP",
    "Produit;Traitement - EIP;Commandes - Topic",
    "Lit;Commande - API;Commandes - BDD",
  ].join("\n");
  const input = page.locator("#file");
  await expect(input).toBeEnabled();
  await input.setInputFiles({
    name: "frontiere-fictive.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });
  const button = page.getByRole("button", { name: "Architecture", exact: true });
  await button.click();
  const zones = page.locator("#graph .architecture-zone");
  await expect(zones).toHaveText(["SI interne", "Frontière", "Hors SI"]);
  const boxes = await zones.evaluateAll((elements) =>
    elements.map((element) => {
      const { left, right } = element.getBoundingClientRect();
      return { left, right };
    }),
  );
  expect(boxes[1]!.left).toBeGreaterThan(boxes[0]!.left);
  expect(boxes[2]!.left).toBeGreaterThan(boxes[1]!.left);
  await expect(page.locator("#graph .architecture-lane")).toHaveText([
    "API et services",
    "EIP",
    "Événements (topics)",
    "Données",
  ]);
  const zoom = page.getByRole("button", { name: "Agrandir", exact: true });
  const externalWidthBefore = (await zones.last().boundingBox())!.width;
  await zoom.click();
  expect((await zones.last().boundingBox())!.width).toBeGreaterThan(externalWidthBefore);
  await page.getByRole("checkbox", { name: "DESIR (ESB) (1)", exact: true }).uncheck();
  await expect(zones).toHaveText(["SI interne", "Hors SI"]);
  await expect(page.locator("#summary")).toContainText("4 flux");
  await page.getByRole("button", { name: "Cartographie", exact: true }).click();
  await expect(zones.first()).toBeHidden();
  await expect(page.locator("#summary")).toContainText("6 flux");
});
