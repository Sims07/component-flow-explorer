import Papa from "papaparse";
import readExcelFile from "read-excel-file/browser";
import { findHeader, importMatrix } from "../domain/opex";
import type { FileImporter } from "../ports/io";

const LIMIT = 80_000_000;

export function decodeCsv(bytes: ArrayBuffer): string {
  const data = new Uint8Array(bytes);
  if (data[0] === 255 && data[1] === 254) return new TextDecoder("utf-16le").decode(data);
  if (data[0] === 254 && data[1] === 255) return new TextDecoder("utf-16be").decode(data);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(data);
  } catch {
    return new TextDecoder("windows-1252").decode(data);
  }
}

export function parseCsv(text: string): string[][] {
  const declared = text.match(/^sep=(.)\r?\n/i);
  const input = declared ? text.slice(declared[0].length) : text;
  const delimiters = declared ? [declared[1] ?? ";"] : [";", ",", "\t", "|"];
  const candidates = delimiters
    .map((delimiter) => {
      const result = Papa.parse<string[]>(input, { delimiter, skipEmptyLines: "greedy" });
      return { result, score: findHeader(result.data).matched };
    })
    .sort((a, b) => b.score - a.score);
  const best = candidates[0];
  if (!best || !best.score || best.result.errors.length) throw new Error("CSV invalide ou en-têtes non reconnus.");
  return best.result.data;
}

export function validateWorkbook(bytes: ArrayBuffer): void {
  const view = new DataView(bytes);
  const size = bytes.byteLength;
  let end = -1;
  for (let i = size - 22; i >= Math.max(0, size - 65_557); i--) {
    if (view.getUint32(i, true) === 0x06054b50 && i + 22 + view.getUint16(i + 20, true) === size) {
      end = i;
      break;
    }
  }
  if (end < 0) throw new Error("Archive XLSX invalide.");
  const count = view.getUint16(end + 10, true);
  let offset = view.getUint32(end + 16, true);
  let total = 0;
  if (!count || count > 2048) throw new Error("Archive XLSX trop complexe.");
  for (let i = 0; i < count; i++) {
    if (offset + 46 > end || view.getUint32(offset, true) !== 0x02014b50) throw new Error("Archive XLSX invalide.");
    if (view.getUint16(offset + 8, true) & 1) throw new Error("Archive XLSX chiffrée.");
    total += view.getUint32(offset + 24, true);
    if (total > 200_000_000) throw new Error("Archive XLSX décompressée trop volumineuse.");
    offset +=
      46 + view.getUint16(offset + 28, true) + view.getUint16(offset + 30, true) + view.getUint16(offset + 32, true);
  }
  if (offset > end) throw new Error("Archive XLSX invalide.");
}

export function createFileImporter(): FileImporter {
  return {
    async read(name, bytes) {
      if (!bytes.byteLength || bytes.byteLength > LIMIT) throw new Error("Fichier vide ou supérieur à 80 Mo.");
      if (/\.csv$/i.test(name)) return { dataset: importMatrix(parseCsv(decodeCsv(bytes))), label: name };
      if (!/\.xlsx$/i.test(name)) throw new Error("Format non pris en charge : choisir CSV ou XLSX.");
      validateWorkbook(bytes);
      const sheets = await readExcelFile(new Blob([bytes]), { worker: false, trim: false });
      const candidates = sheets
        .map((sheet) => {
          const matrix = sheet.data.map((row) =>
            row.map((cell) => (cell instanceof Date ? cell.toISOString() : String(cell ?? ""))),
          );
          return { label: name + " / " + sheet.sheet, matrix, score: findHeader(matrix).matched };
        })
        .sort((a, b) => b.score - a.score);
      const best = candidates[0];
      if (!best) throw new Error("Aucune feuille Excel lisible.");
      return { dataset: importMatrix(best.matrix), label: best.label };
    },
  };
}
