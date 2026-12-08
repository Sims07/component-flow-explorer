import Papa from "papaparse";
import readExcelFile from "read-excel-file/browser";
import { findSsaHeader, importSsaMatrix } from "../domain/ssa-import";
import type { SsaMatrix } from "../domain/ssa-import";
import type { SsaFileImporter } from "../ports/ssa-io";
import { decodeCsv, validateWorkbook } from "./file-importer";

const LIMIT = 80_000_000;

export function normalizeSsaUrl(value: string): string {
  if (!/^https?:\/\//i.test(value) || /[\s\\]/u.test(value)) return "";
  try {
    const url = new URL(value);
    return url.username || url.password ? "" : url.href;
  } catch {
    return "";
  }
}

function parseSsaCsv(text: string): SsaMatrix {
  const declared = text.match(/^sep=(.)\r?\n/i);
  const input = declared ? text.slice(declared[0].length) : text;
  const delimiters = declared ? [declared[1]!] : [";", ",", "\t", "|"];
  const matches = delimiters.filter(
    (delimiter) => findSsaHeader(Papa.parse<string[]>(input, { delimiter, preview: 30 }).data) !== null,
  );
  if (matches.length > 1) throw new Error("Plusieurs séparateurs CSV SSA possibles.");
  const delimiter = matches[0];
  if (!delimiter) throw new Error("En-têtes SSA introuvables dans le fichier CSV.");
  const parsed = Papa.parse<string[]>(input, { delimiter });
  if (parsed.errors.length) throw new Error("CSV SSA invalide.");
  return parsed.data;
}

export function createSsaFileImporter(): SsaFileImporter {
  return {
    async read(name, bytes) {
      if (!bytes.byteLength || bytes.byteLength > LIMIT) throw new Error("Fichier vide ou supérieur à 80 Mo.");
      if (/\.csv$/i.test(name))
        return { label: name, dataset: importSsaMatrix(parseSsaCsv(decodeCsv(bytes)), normalizeSsaUrl) };
      if (!/\.xlsx$/i.test(name)) throw new Error("Format SSA non pris en charge : choisir CSV ou XLSX.");
      validateWorkbook(bytes);
      const sheets = await readExcelFile(new Blob([bytes]), { trim: false });
      const candidates = sheets.filter((sheet) => findSsaHeader(sheet.data) !== null);
      if (candidates.length > 1)
        throw new Error(
          "Plusieurs feuilles Excel comportent des en-têtes SSA. Conserve une seule feuille SSA et réessaie.",
        );
      const sheet = candidates[0];
      if (!sheet) throw new Error("Aucune feuille Excel avec les en-têtes SSA requis.");
      return { label: name + " / " + sheet.sheet, dataset: importSsaMatrix(sheet.data, normalizeSsaUrl) };
    },
  };
}
