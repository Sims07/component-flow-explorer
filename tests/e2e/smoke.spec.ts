import { expect, test } from "@playwright/test";

test("the synthetic summary is usable without external network access", async ({ page }) => {
  const external: string[] = [];
  await page.route("**/*", async (route) => {
    if (new URL(route.request().url()).origin === "http://127.0.0.1:4173") {
      await route.continue();
    } else {
      external.push(route.request().url());
      await route.abort();
    }
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Component Flow Explorer" })).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("2 composants · 2 flux · 1 synchrone · 1 asynchrone");
  expect(external).toEqual([]);
});
