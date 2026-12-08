import { expect, test } from "@playwright/test";
import { LAST_IMPORT_DB } from "../../src/flow-exploration/adapters/indexed-db-last-import";
import { HEADERS } from "../../src/flow-exploration/domain/flow-import";
import { workbookBytes } from "../fixtures/workbook";

const csv = {
  name: "dernier-import-fictif.csv",
  mimeType: "text/csv",
  buffer: Buffer.from([HEADERS.join(";"), "Flux mémorisé;;;Source;;Cible;;;;;S"].join("\n")),
};
const xlsx = {
  name: "remplacement-fictif.xlsx",
  mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  buffer: Buffer.from(workbookBytes()),
};

test("remembers a valid import after reload, keeps it after invalid or cancelled replacement, and erases only its own record", async ({
  page,
}) => {
  await page.goto("/");
  const input = page.locator("#file");
  const storage = page.locator("#last-import-status");
  const importStatus = page.locator("#status");
  const clear = page.getByRole("button", { name: "Effacer l’import mémorisé" });
  await expect(input).toBeEnabled();
  await input.setInputFiles(csv);
  await expect(storage).toHaveText("Dernier import mémorisé sur cet appareil.");
  await page.reload();
  await expect(importStatus).toContainText("Import restauré · " + csv.name);
  await expect(page.locator("#summary")).toContainText("1 flux");
  await input.setInputFiles({ ...csv, buffer: Buffer.from("invalide") });
  await expect(importStatus).toContainText("Jeu précédent conservé");
  await input.setInputFiles(xlsx);
  await page.getByRole("button", { name: "Annuler l’import" }).click();
  await expect(importStatus).toContainText("Import annulé");
  await page.reload();
  await expect(importStatus).toContainText("Import restauré · " + csv.name);

  // A different app can share this origin; its database must not be touched.
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open("simulated-neighbor-app", 1);
        open.onupgradeneeded = () => open.result.createObjectStore("its-data");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction("its-data", "readwrite");
          tx.objectStore("its-data").put(42, "keep");
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
        };
      }),
  );
  await page.getByRole("button", { name: "Données fictives" }).click();
  await expect(importStatus).toContainText("Données fictives");
  await page.reload();
  await expect(importStatus).toContainText("Import restauré · " + csv.name);
  await clear.click();
  await expect(storage).toContainText("Import mémorisé effacé");
  await expect(page.locator("#summary")).toContainText("1 flux");
  await page.reload();
  await expect(input).toBeEnabled();
  await expect(importStatus).toContainText("Données fictives");
  await expect(clear).toBeHidden();
  const remaining = await page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open("simulated-neighbor-app");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const request = db.transaction("its-data").objectStore("its-data").get("keep");
          request.onsuccess = () => {
            db.close();
            resolve(request.result);
          };
        };
      }),
  );
  expect(remaining).toBe(42);
});

test("commits an XLSX replacement and only stores normalized cells, not the source file", async ({ page }) => {
  await page.goto("/");
  const input = page.locator("#file");
  await expect(input).toBeEnabled();
  await input.setInputFiles(csv);
  await expect(page.getByRole("button", { name: "Effacer l’import mémorisé" })).toBeVisible();
  await input.setInputFiles(xlsx);
  await expect(page.locator("#status")).toContainText("remplacement-fictif.xlsx");
  const localRecord = () =>
    page.evaluate(
      (name) =>
        new Promise((resolve, reject) => {
          const open = indexedDB.open(name, 1);
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const db = open.result;
            const request = db.transaction("imports").objectStore("imports").get("last");
            request.onsuccess = () => {
              db.close();
              resolve(request.result);
            };
          };
        }),
      LAST_IMPORT_DB,
    );
  await expect.poll(localRecord).toEqual({
    version: 1,
    label: "remplacement-fictif.xlsx / Echanges",
    dataset: {
      rows: expect.any(Array),
      matched: 4,
      skipped: 0,
      missing: HEADERS.filter((_, index) => ![0, 3, 5, 10].includes(index)),
    },
  });
  await page.reload();
  await expect(page.locator("#status")).toContainText("Import restauré · remplacement-fictif.xlsx / Echanges");
});
