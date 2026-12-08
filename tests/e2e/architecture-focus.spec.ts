import { expect, test } from "@playwright/test";
import { categoryColor } from "../../src/flow-exploration/adapters/cytoscape-renderer";
import { HEADERS } from "../../src/flow-exploration/domain/flow-import";

test("clicking an architecture node highlights its distant caller but not its outgoing flow", async ({ page }) => {
  await page.goto("/");
  const fixture = [
    ["Portail", "Service commandes"],
    ["Service commandes", "Commandes_BDD"],
    ["Commandes_BDD", "SortieTopic"],
  ];
  const rows = fixture.map(([source, target], index) => {
    const row = HEADERS.map(() => "");
    row[0] = "Flux fictif " + index;
    row[3] = source!;
    row[5] = target!;
    return row.join(";");
  });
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
  async function findNode(kind: string) {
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
    }, categoryColor(kind));
  }

  await expect.poll(() => findNode("Front / interface")).not.toBeNull();
  await expect.poll(() => findNode("Topic")).not.toBeNull();
  const target = await findNode("Base de données");
  expect(target).not.toBeNull();
  const bounds = await canvas.boundingBox();
  expect(bounds).not.toBeNull();
  await page.mouse.click(bounds!.x + target!.x, bounds!.y + target!.y);
  await expect(
    page.getByRole("complementary", { name: "Inspecteur" }).getByRole("heading", {
      name: "Commandes_BDD",
    }),
  ).toBeVisible();
  await expect.poll(() => findNode("Topic")).toBeNull();
  await expect.poll(() => findNode("Front / interface")).not.toBeNull();
  await page.getByLabel("Mode focus").uncheck();
  await expect.poll(() => findNode("Topic")).not.toBeNull();
});

test("the Architecture tab filters components and incident links without changing Cartographie", async ({ page }) => {
  await page.goto("/");
  const chain = [
    ["Portail", "PortailBFF"],
    ["PortailBFF", "Service commandes"],
    ["Service commandes", "BatchArchive"],
    ["BatchArchive", "Archives_BDD"],
    ["Service commandes", "EIP_Routeur"],
  ];
  const rows = chain.map(([source, destination], index) => {
    const row = HEADERS.map(() => "");
    row[0] = "Flux fictif " + index;
    row[3] = source!;
    row[5] = destination!;
    return row.join(";");
  });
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
  await expect(types.getByRole("checkbox", { name: "BFF", exact: true })).toBeChecked();
  await expect(types.getByRole("checkbox", { name: "EIP", exact: true })).toBeChecked();
  await expect(types.getByRole("checkbox", { name: "Fronts", exact: true })).toBeChecked();
  await types.getByRole("checkbox", { name: "BFF", exact: true }).uncheck();
  await expect(stats).toContainText("5 composants");
  await expect(stats).toContainText("3 flux");
  await types.getByRole("checkbox", { name: "Batchs", exact: true }).uncheck();
  await expect(stats).toContainText("4 composants");
  await expect(stats).toContainText("1 flux");
  await types.getByRole("checkbox", { name: "Bases de données", exact: true }).uncheck();
  await expect(stats).toContainText("3 composants");
  await page.getByRole("button", { name: "Cartographie", exact: true }).click();
  await expect(types).toBeHidden();
  await expect(stats).toContainText("6 composants");
  await expect(stats).toContainText("5 flux");
  await architecture.click();
  await expect(stats).toContainText("3 composants");
  await expect(types.getByRole("checkbox", { name: "BFF", exact: true })).not.toBeChecked();
});
