import Papa from "papaparse";
import readExcelFile from "read-excel-file/browser";
import { findLineageHeader, importLineageMatrix } from "../domain/lineage";
import { decodeCsv, validateWorkbook } from "./file-importer";

const MAX_BYTES = 80_000_000;

function parseCsv(text: string): readonly (readonly string[])[] {
  const declared = text.match(/^sep=([;,|\t])\r?\n/i);
  const input = declared ? text.slice(declared[0].length) : text;
  const delimiters = declared ? [declared[1]!] : [";", ",", "\t", "|"];
  const matches = delimiters.filter(
    (delimiter) => findLineageHeader(Papa.parse<string[]>(input, { delimiter, preview: 30 }).data) !== null,
  );
  if (matches.length > 1) throw new Error("Plusieurs séparateurs possibles dans le référentiel CSV.");
  const delimiter = matches[0];
  if (!delimiter) throw new Error("En-têtes du référentiel SSA / CO / CL introuvables dans le fichier CSV.");
  const parsed = Papa.parse<string[]>(input, { delimiter });
  if (parsed.errors.length) throw new Error("Référentiel CSV invalide.");
  return parsed.data;
}

export function createLineageFileImporter() {
  return {
    async read(bytes: ArrayBuffer, name: string) {
      if (!bytes.byteLength || bytes.byteLength > MAX_BYTES) throw new Error("Fichier vide ou supérieur à 80 Mo.");
      if (/\.csv$/i.test(name)) {
        const matrix = parseCsv(decodeCsv(bytes));
        return { label: name, matrix, dataset: importLineageMatrix(matrix) };
      }
      if (!/\.xlsx$/i.test(name)) throw new Error("Format du référentiel non pris en charge : choisir CSV ou XLSX.");
      validateWorkbook(bytes);
      const sheets = await readExcelFile(new Blob([bytes]), { trim: false });
      const candidates = sheets.filter(({ data }) => findLineageHeader(data) !== null);
      if (candidates.length > 1)
        throw new Error("Plusieurs feuilles Excel comportent les en-têtes du référentiel SSA / CO / CL.");
      const sheet = candidates[0];
      if (!sheet) throw new Error("Aucune feuille Excel avec les en-têtes du référentiel SSA / CO / CL.");
      return { label: name + " / " + sheet.sheet, matrix: sheet.data, dataset: importLineageMatrix(sheet.data) };
    },
  };
}
