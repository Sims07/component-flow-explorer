import { expect, test } from "@playwright/test";
import { HEADERS } from "../../src/flow-exploration/domain/flow-import";

test("architecture layout announces loading before calculating a large synthetic graph", async ({ page }) => {
  await page.goto("/");
  const rows = Array.from({ length: 889 }, (_, index) => {
    const row = HEADERS.map(() => "");
    row[0] = "Flux fictif " + index;
    row[3] = "Front - Fictif " + (index % 426);
    row[5] = "Front - Fictif " + ((index + 1 + Math.floor(index / 426)) % 426);
    row[10] = "S";
    return row.join(";");
  });
  await expect(page.locator("#file")).toBeEnabled();
  await page.locator("#file").setInputFiles({
    name: "carte-fictive.csv",
    mimeType: "text/csv",
    buffer: Buffer.from([HEADERS.join(";"), ...rows].join("\n")),
  });
  await expect(page.locator("#summary")).toContainText("426 composants");
  await expect(page.locator("#summary")).toContainText("889 flux");
  await expect(page.getByRole("progressbar", { name: "Import en cours" })).toBeHidden();
  // Start with a different rendered layout, then switch to architecture from the actual control.
  const layout = page.getByLabel("Disposition");
  await layout.selectOption("grid");
  await expect(page.locator("#graph-layout-status")).toHaveText("Disposition appliquée.");
  await page.getByRole("button", { name: "Cartographie", exact: true }).click();
  await layout.scrollIntoViewIfNeeded();
  const during = await layout.evaluate(async (select: HTMLSelectElement) => {
    select.value = "architecture";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    await new Promise(requestAnimationFrame);
    const progress = document.getElementById("graph-layout-progress")!;
    const feedback = document.getElementById("graph-layout-feedback")!;
    const bounds = progress.getBoundingClientRect();
    return {
      busy: document.getElementById("graph-frame")!.getAttribute("aria-busy"),
      message: feedback.textContent?.trim(),
      height: bounds.height,
      nearControl: Math.abs(feedback.getBoundingClientRect().top - select.getBoundingClientRect().bottom) < 150,
    };
  });
  expect(during).toMatchObject({ busy: "true", message: "Calcul de la disposition…", nearControl: true });
  expect(during.height).toBeGreaterThan(0);
  await expect(page.getByRole("progressbar", { name: "Calcul de la carte" })).toBeHidden();
  await expect(page.locator("#graph-layout-status")).toHaveText("Disposition appliquée.");
  await expect(page.locator("#graph-frame")).toHaveAttribute("aria-busy", "false");
  await expect(page.getByRole("button", { name: "Exporter PNG" })).toBeEnabled();
  await expect(layout).toHaveValue("architecture");
});
