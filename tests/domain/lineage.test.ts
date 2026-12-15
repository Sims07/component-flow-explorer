import { expect, it } from "vitest";
import { findLineageHeader, importLineageMatrix, resolveLineageSsa } from "../../src/flow-exploration/domain/lineage";

const header = [
  " Module de   Diffusion ",
  "Label ( Date Mep )",
  "Etat Module",
  "Nature du Module",
  "Composant\nLogiciel",
  "État CL",
  "Deprecated",
  "Nom court CO-- ou SSA--",
  "Nom SSA--",
  "Définition SSA--",
  "Nom Patrimoine",
  "Type de Filière",
  "Fabricant",
  "Id Hopex MD",
  "Id Hopex CL",
  "Id HOPEX SSA",
  "Code SSA",
];

function row(suffix: Partial<Record<number, unknown>> = {}) {
  const values: unknown[] = [
    "Paquet A",
    "2026-01-03",
    "Publié",
    "Migration",
    "Stockage",
    "Actif",
    false,
    "CO--Socle",
    "SSA--Atlas",
    "Description",
    "Patrimoine A",
    "Filière",
    "Atelier",
    "MD-1",
    "CL-1",
    "SSA-1",
    "CODE-1",
  ];
  for (const [index, value] of Object.entries(suffix)) values[Number(index)] = value;
  return values;
}

it("reads irregular headers and deduplicates identical source rows without losing COs or deployments", () => {
  const matrix = [
    ["Export synthétique"],
    header,
    row(),
    row(),
    row({ 7: "CO--Interface", 1: new Date("2026-02-01"), 6: "Oui" }),
    row({ 7: "SSA--Atlas", 13: "MD-2", 6: "Non" }),
    [],
    row({ 8: "" }),
  ];
  expect(findLineageHeader(matrix)).toBe(1);
  const dataset = importLineageMatrix(matrix);
  expect(dataset.skipped).toBe(1);
  expect(dataset.rows).toHaveLength(3);
  expect(dataset.rows.map(({ coName, clId, moduleId, deprecated }) => [coName, clId, moduleId, deprecated])).toEqual([
    ["CO--Socle", "id:CL-1", "id:MD-1", false],
    ["CO--Interface", "id:CL-1", "id:MD-1", true],
    ["", "id:CL-1", "id:MD-2", false],
  ]);
  expect(dataset.rows[1]?.deploymentLabel).toBe("2026-02-01T00:00:00.000Z");
  expect(dataset.rows[0]?.filiere).toBe("Filière");
  expect(dataset.rows[0]?.manufacturer).toBe("Atelier");
});

it("recovers explicit IDs only from matching in-file evidence, preserves shared usage and keeps name-only CLs scoped", () => {
  const dataset = importLineageMatrix([
    header,
    row(),
    row({ 13: "", 14: "", 15: "", 16: "", 6: true }),
    row({ 7: "CO--Interface", 14: "" }),
    row({ 8: "SSA--Boréal", 15: "SSA-2", 16: "CODE-2" }),
    row({ 8: "SSA--Atlas", 10: "Patrimoine B", 15: "", 16: "", 14: "", 0: "", 13: "" }),
    row({ 8: "SSA--Atlas", 10: "Patrimoine B", 15: "", 16: "CODE-B", 14: "", 0: "", 13: "" }),
  ]);
  expect(dataset.rows[1]).toMatchObject({ ssaId: "id:SSA-1", clId: "id:CL-1", moduleId: "id:MD-1" });
  expect(dataset.rows[2]?.clId).not.toBe("id:CL-1");
  expect(dataset.rows[3]).toMatchObject({ ssaId: "id:SSA-2", clId: "id:CL-1" });
  expect(dataset.rows[4]?.ssaId).toBe(dataset.rows[5]?.ssaId);
  expect(dataset.rows[4]?.moduleId).toBe("");
  expect(dataset.rows[4]?.clId).not.toBe(dataset.rows[2]?.clId);
});

it("links by a unique code or exact scoped name, and exposes conflicts without guessing", () => {
  const dataset = importLineageMatrix([
    header,
    row(),
    row({ 15: "SSA-2", 16: "CODE-2", 10: "Patrimoine B" }),
    row({ 15: "SSA-3", 16: "", 8: "SSA--Boréal" }),
  ]);
  expect(resolveLineageSsa(dataset, { name: "Ancien libellé", code: " CODE-1 " })).toEqual({
    status: "matched",
    id: "id:SSA-1",
  });
  expect(resolveLineageSsa(dataset, { name: "atlas", patrimoine: "Patrimoine A" })).toEqual({
    status: "matched",
    id: "id:SSA-1",
  });
  expect(resolveLineageSsa(dataset, { name: "SSA--Boréal", code: "ABSENT" })).toEqual({
    status: "matched",
    id: "id:SSA-3",
  });
  expect(resolveLineageSsa(dataset, { name: "atlas" })).toEqual({ status: "ambiguous" });
  expect(resolveLineageSsa(dataset, { name: "atlas", code: "CODE-1", patrimoine: "Patrimoine B" })).toEqual({
    status: "ambiguous",
  });
  expect(resolveLineageSsa(dataset, { name: "atlas", code: "UNKNOWN", patrimoine: "Patrimoine A" })).toEqual({
    status: "ambiguous",
  });
  expect(resolveLineageSsa(dataset, { name: "atl", patrimoine: "Patrimoine A" })).toEqual({ status: "unmatched" });
});

it("detects duplicated codes and structurally invalid imports", () => {
  const dataset = importLineageMatrix([header, row(), row({ 15: "SSA-2", 8: "SSA--Boréal" })]);
  expect(resolveLineageSsa(dataset, { name: "atlas", code: "CODE-1" })).toEqual({ status: "ambiguous" });
  expect(findLineageHeader([["Nom SSA--"]])).toBeNull();
  expect(() => importLineageMatrix([["Nom SSA--"]])).toThrow("Composant Logiciel");
  expect(() => importLineageMatrix([header, header])).toThrow("Plusieurs lignes");
  expect(() => importLineageMatrix([[...header, "Nom SSA--"]])).toThrow("Plusieurs colonnes");
  expect(() => importLineageMatrix([header, row({ 4: "", 8: "" })])).toThrow("Aucun lien");
});
