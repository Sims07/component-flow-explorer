import { expect, it } from "vitest";
import { createLineageFileImporter } from "../../src/flow-exploration/adapters/lineage-file-importer";
import { createIndexedDbLastLineageImport } from "../../src/flow-exploration/adapters/indexed-db-last-lineage-import";
import { ssaWorkbookBytes } from "../fixtures/ssa-workbook";

const rows = [
  ["Nom SSA--", "Composant Logiciel", "Nom court CO-- ou SSA--", "Id HOPEX SSA", "Id Hopex CL"],
  ["SSA-- Exemple", "CL Fictif", "CO-- Groupe", "S1", "C1"],
];
const importer = createLineageFileImporter();

it("reads a delimited reference CSV without using exchange headers", async () => {
  const csv = "sep=;\r\n" + rows.map((row) => row.join(";")).join("\r\n");
  const imported = await importer.read(new TextEncoder().encode(csv).buffer, "référentiel.csv");
  expect(imported.label).toBe("référentiel.csv");
  expect(imported.matrix).toEqual(rows);
  expect(imported.dataset.rows).toHaveLength(1);
  expect(imported.dataset.rows[0]?.clName).toBe("CL Fictif");
});

it("selects only the reference XLSX sheet, and reports multiple candidates", async () => {
  const note = { name: "Notes", rows: [["Notes fictives"]] };
  const relevant = { name: "Référentiel", rows };
  const book = ssaWorkbookBytes(note, relevant);
  const bytes = Uint8Array.from(book).buffer;
  await expect(importer.read(bytes, "essaie.xlsx")).resolves.toMatchObject({ label: "essaie.xlsx / Référentiel" });
  await expect(
    importer.read(Uint8Array.from(ssaWorkbookBytes(relevant, { ...relevant, name: "Copie" })).buffer, "double.xlsx"),
  ).rejects.toThrow(/Plusieurs feuilles/);
});

it("rejects foreign headers and snapshot data before accessing IndexedDB", async () => {
  const bytes = new TextEncoder().encode("Émetteur;Récepteur\nA;B").buffer;
  await expect(importer.read(bytes, "échanges.csv")).rejects.toThrow(/En-têtes du référentiel/);
  const storage = createIndexedDbLastLineageImport(() => {
    throw new Error("Unusable factory");
  });
  await expect(storage.save("x.csv", [[{ nested: true }]])).rejects.toThrow(/invalide/);
  await expect(storage.save("x".repeat(1024), rows)).rejects.toThrow(/invalide/);
});
