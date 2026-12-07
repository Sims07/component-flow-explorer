import { expect, it } from "vitest";
import {
  createFileImporter,
  decodeCsv,
  parseCsv,
  validateWorkbook,
} from "../../src/flow-exploration/adapters/file-importer";
import { workbookBytes } from "../fixtures/workbook";

const bytes = (text: string) => new TextEncoder().encode(text).buffer;

it("imports semicolon, comma, tab and declared separators; handles multiline quoted cells", async () => {
  for (const delimiter of [";", ",", "\t", "|"]) {
    const csv = ["Nom", "Appelant", "Appelé"].join(delimiter) + '\n"multi\nligne"' + delimiter + "A" + delimiter + "B";
    const result = await createFileImporter().read("fictif.csv", bytes(csv));
    expect(result.dataset.rows[0]?.values[0]).toBe("multi\nligne");
  }
  expect(parseCsv("sep=;\nAppelant;Appelé\na;b")).toHaveLength(2);
  expect(() => parseCsv("junk")).toThrow();
  expect(() => parseCsv('Appelant;Appelé\n"a;b')).toThrow();
});

it("decodes UTF-8, Windows-1252 and UTF-16 BOMs", () => {
  expect(decodeCsv(bytes("Appelé"))).toBe("Appelé");
  expect(decodeCsv(Uint8Array.from([65, 233]).buffer)).toBe("Aé");
  expect(decodeCsv(Uint8Array.from([255, 254, 65, 0]).buffer)).toBe("A");
  expect(decodeCsv(Uint8Array.from([254, 255, 0, 65]).buffer)).toBe("A");
});

it("imports a synthetic XLSX and rejects malformed/unsupported files", async () => {
  const input = new Uint8Array(workbookBytes()).buffer;
  expect(() => validateWorkbook(input)).not.toThrow();
  const result = await createFileImporter().read("fictif.xlsx", input);
  expect(result.label).toContain("Echanges");
  expect(result.dataset.graph.flows).toHaveLength(1);
  await expect(createFileImporter().read("x.xlsx", bytes("invalid"))).rejects.toThrow();
  await expect(createFileImporter().read("x.xls", bytes("invalid"))).rejects.toThrow("Format");
  await expect(createFileImporter().read("empty.csv", new ArrayBuffer(0))).rejects.toThrow("vide");
});
