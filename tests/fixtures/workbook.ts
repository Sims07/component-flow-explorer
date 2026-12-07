import { strToU8, zipSync } from "fflate";

export function workbookBytes(rowCount = 1): Uint8Array {
  const cell = (ref: string, text: string) => '<c r="' + ref + '" t="inlineStr"><is><t>' + text + "</t></is></c>";
  let seed = 123456789;
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const payload = () =>
    Array.from({ length: 600 }, () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return alphabet[(seed >>> 16) % alphabet.length];
    }).join("");
  const rows = Array.from({ length: rowCount }, (_, index) => {
    const r = index + 2;
    return (
      '<row r="' +
      r +
      '">' +
      cell("A" + r, rowCount === 1 ? "Flux fictif" : "Flux fictif " + index) +
      cell("B" + r, rowCount === 1 ? "Source" : "Composant " + (index % 150)) +
      cell("C" + r, rowCount === 1 ? "Cible" : "Composant " + ((index + 1) % 150)) +
      cell("D" + r, "S") +
      (rowCount === 1 ? "" : cell("E" + r, payload())) +
      "</row>"
    );
  }).join("");
  const sheet =
    '<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' +
    '<row r="1">' +
    cell("A1", "Nom") +
    cell("B1", "Appelant") +
    cell("C1", "Appelé") +
    cell("D1", "Type d\'échange (A/S)") +
    (rowCount === 1 ? "" : cell("E1", "Commentaire")) +
    "</row>" +
    rows +
    "</sheetData></worksheet>";
  const parts: Record<string, string> = {
    "[Content_Types].xml":
      '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    "_rels/.rels":
      '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    "xl/workbook.xml":
      '<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Echanges" sheetId="1" r:id="rId1"/></sheets></workbook>',
    "xl/_rels/workbook.xml.rels":
      '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/worksheets/sheet1.xml": sheet,
  };
  return zipSync(Object.fromEntries(Object.entries(parts).map(([name, text]) => [name, strToU8(text)])));
}
