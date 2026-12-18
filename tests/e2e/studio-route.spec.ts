import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("moves a flux horizontally, undo/reset work and draw.io keeps its route", async ({ page, isMobile }) => {
  await page.goto("/");
  const entry = page.getByRole("button", { name: "Composer", exact: true });
  const studio = page.getByRole("main", { name: "Atelier de schémas" });
  await entry.click();
  const sources = page.locator("#ssa-file");
  await expect(sources).toBeEnabled();
  await sources.setInputFiles({
    name: "flux-fictif.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Nom;Émetteur;Récepteur\nConsulter;Atlas;Boréal"),
  });
  await studio.getByRole("button", { name: "Ajouter : Atlas", exact: true }).click();
  await studio.getByRole("button", { name: "Ajouter : Boréal", exact: true }).click();
  await studio.getByRole("checkbox", { name: /Consulter/ }).check();
  await studio.getByRole("button", { name: "Ajuster", exact: true }).click();
  const connector = studio.locator("path.studio-edge");
  const automatic = (await connector.getAttribute("d"))!;
  const label = studio.getByRole("button", { name: "Déplacer le flux : Consulter" });
  if (isMobile) {
    await label.tap();
    await studio.getByRole("button", { name: "Décaler le flux vers la gauche" }).click();
  } else {
    await label.scrollIntoViewIfNeeded();
    const box = (await label.boundingBox())!;
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 25, y, { steps: 5 });
    await page.mouse.up();
  }
  await expect(connector).not.toHaveAttribute("d", automatic);
  await studio.getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(connector).toHaveAttribute("d", automatic);
  await label.press("Shift+ArrowLeft");
  await expect(connector).not.toHaveAttribute("d", automatic);
  const keyboard = (await connector.getAttribute("d"))!;
  const download = page.waitForEvent("download");
  await studio.getByRole("button", { name: "Exporter en draw.io" }).click();
  expect(await readFile((await (await download).path())!, "utf8")).toContain('<Array as="points">');
  await page.reload();
  await entry.click();
  await expect(connector).toHaveAttribute("d", keyboard);
  await studio.getByRole("button", { name: "Ajuster", exact: true }).click();
  await label.click();
  await studio.getByRole("button", { name: "Rétablir le tracé automatique" }).click();
  await expect(connector).toHaveAttribute("d", automatic);

  await label.click();
  const start = studio.locator(".studio-anchor.start");
  const end = studio.locator(".studio-anchor.end");
  const source = studio.locator("article.studio-ssa").first();
  await start.dragTo(source, { targetPosition: { x: 45, y: 2 } });
  const moved = await connector.getAttribute("d");
  expect(moved).not.toBe(automatic);
  await expect(start).toBeVisible();
  const canvas = studio.getByLabel("Zone de dépôt des SSA");
  await expect(canvas).toHaveCSS("overflow", "auto");
  await expect(canvas).toHaveCSS("scrollbar-width", "none");
  const before = (await source.boundingBox())!;
  const area = (await canvas.boundingBox())!;
  await page.mouse.move(area.x + 12, area.y + 12);
  await page.mouse.down();
  await page.mouse.move(area.x + 72, area.y + 52, { steps: 6 });
  await page.mouse.up();
  const after = (await source.boundingBox())!;
  expect(after.x - before.x).toBeCloseTo(60, 0);
  expect(after.y - before.y).toBeCloseTo(40, 0);
  expect(
    await canvas.evaluate((node: HTMLElement) => ({
      horizontalOverflow: node.scrollWidth > node.clientWidth,
      verticalOverflow: node.scrollHeight > node.clientHeight,
      horizontalGutter: node.offsetHeight - node.clientHeight,
      verticalGutter: node.offsetWidth - node.clientWidth,
    })),
  ).toEqual({ horizontalOverflow: true, verticalOverflow: true, horizontalGutter: 0, verticalGutter: 0 });
  await expect(start).toBeVisible();
  await expect(connector).toHaveAttribute("d", moved!);
  await studio.getByRole("button", { name: "Ajuster", exact: true }).click();
  await expect.poll(async () => (await source.boundingBox())!.x).toBeCloseTo(before.x, 0);
  await studio.getByLabel("Zone de dépôt des SSA").click({ position: { x: 5, y: 5 } });
  await expect(label).toHaveAttribute("aria-pressed", "false");
  await expect(start).toHaveCount(0);
  await expect(end).toHaveCount(0);
  await expect(studio.locator(".studio-route-panel")).toBeHidden();
  await expect(connector).toHaveAttribute("d", moved!);
  await label.click();
  await expect(start).toBeVisible();
  await start.press("Escape");
  await expect(label).toHaveAttribute("aria-pressed", "false");
  await expect(start).toHaveCount(0);
  await expect(label).toBeFocused();
  await expect(connector).toHaveAttribute("d", moved!);
  await label.click();
  await end.press("ArrowDown");
  await expect(connector).not.toHaveAttribute("d", moved!);
  await studio.getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(connector).toHaveAttribute("d", moved!);
  const saved = page.waitForEvent("download");
  await studio.getByRole("button", { name: "Exporter en draw.io" }).click();
  const xml = await readFile((await (await saved).path())!, "utf8");
  expect(xml).toContain("exitY=0;");
  expect(xml).toContain('source="n2" target="n3"');
  await page.reload();
  await entry.click();
  await expect(connector).toHaveAttribute("d", moved!);
  await label.click();
  await studio.getByRole("button", { name: "Rétablir le tracé automatique" }).click();
  await expect(connector).toHaveAttribute("d", automatic);
});
