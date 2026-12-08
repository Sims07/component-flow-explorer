import { strToU8, zipSync } from "fflate";
import type { SsaMatrix } from "../../src/flow-exploration/domain/ssa-import";

const xml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

export function ssaWorkbookBytes(...sheets: readonly { name: string; rows: SsaMatrix }[]): Uint8Array {
  const office = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const relationships = "http://schemas.openxmlformats.org/package/2006/relationships";
  const spreadsheet = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const content = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
  const parts: Record<string, string> = {
    "[Content_Types].xml": `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${content}sheet.main+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${content}worksheet+xml"/>`).join("")}</Types>`,
    "_rels/.rels": `<Relationships xmlns="${relationships}"><Relationship Id="rId1" Type="${office}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `<workbook xmlns="${spreadsheet}" xmlns:r="${office}"><sheets>${sheets.map(({ name }, i) => `<sheet name="${xml(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<Relationships xmlns="${relationships}">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${office}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}</Relationships>`,
  };
  for (const [sheet, { rows }] of sheets.entries()) {
    const body = rows
      .map(
        (row, i) =>
          `<row r="${i + 1}">${row
            .map((cell, j) => {
              if (cell === null) return "";
              const ref = String.fromCharCode(65 + j) + (i + 1);
              if (typeof cell === "number") return `<c r="${ref}" t="n"><v>${cell}</v></c>`;
              return `<c r="${ref}" t="inlineStr"><is><t>${xml(String(cell))}</t></is></c>`;
            })
            .join("")}</row>`,
      )
      .join("");
    parts[`xl/worksheets/sheet${sheet + 1}.xml`] =
      `<worksheet xmlns="${spreadsheet}"><sheetData>${body}</sheetData></worksheet>`;
  }
  return zipSync(Object.fromEntries(Object.entries(parts).map(([name, text]) => [name, strToU8(text)])));
}
