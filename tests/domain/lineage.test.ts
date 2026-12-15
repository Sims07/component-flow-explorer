import { expect, it } from "vitest";
import {
  findLineageHeader,
  importLineageMatrix,
  resolveLineageComponent,
  resolveLineageSsa,
} from "../../src/flow-exploration/domain/lineage";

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
  expect(dataset.rows.map(({ coName, clId, deprecated }) => [coName, clId, deprecated])).toEqual([
    ["CO--Socle", "stockage", false],
    ["CO--Interface", "stockage", true],
    ["", "stockage", false],
  ]);
  expect(new Set(dataset.rows.map((item) => item.moduleId)).size).toBe(1);
  expect(dataset.rows[1]?.deploymentLabel).toBe("2026-02-01T00:00:00.000Z");
  expect(dataset.rows[0]?.filiere).toBe("Filière");
  expect(dataset.rows[0]?.manufacturer).toBe("Atelier");
});

it("uses the three name columns, ignoring even conflicting IDs and codes", () => {
  const dataset = importLineageMatrix([
    header,
    row(),
    row({ 13: "OTHER-MD", 14: "OTHER-CL", 15: "OTHER-SSA", 16: "OTHER-CODE" }),
    row({ 7: "Interface", 14: "", 15: "" }),
    row({ 8: "SSA--Boréal", 15: "SSA-1", 16: "CODE-1" }),
    row({ 4: "Autre CL", 14: "CL-1" }),
  ]);
  expect(dataset.rows).toHaveLength(4);
  expect(dataset.rows[1]?.coName).toBe("Interface");
  const atlas = dataset.rows[0]!.ssaId;
  const boreal = dataset.rows[2]!.ssaId;
  expect(atlas).not.toBe(boreal);
  expect(dataset.rows[3]?.clId).not.toBe(dataset.rows[0]?.clId);
  expect(resolveLineageComponent(dataset, "  STOCKAGE ")).toMatchObject({ clId: "stockage" });
  expect(resolveLineageComponent(dataset, "CO--Interface").ssaIds).toEqual([atlas]);
  expect(resolveLineageComponent(dataset, "Socle").ssaIds).toEqual([atlas, boreal]);
  expect(resolveLineageComponent(dataset, "CL-1")).toMatchObject({ clId: undefined, ssaIds: [] });
});

it("links SSA by name only, using patrimoine to distinguish homonyms", () => {
  const dataset = importLineageMatrix([
    header,
    row(),
    row({ 15: "SSA-1", 16: "CODE-1", 10: "Patrimoine B" }),
    row({ 15: "SSA-1", 16: "CODE-1", 8: "SSA--Boréal" }),
  ]);
  const ancienLibelle = { name: "Ancien libellé", code: "CODE-1" };
  expect(resolveLineageSsa(dataset, ancienLibelle)).toEqual({ status: "unmatched" });
  const atlas = { name: "  SSA--ATLAS", patrimoine: "Patrimoine A", code: "OBSOLETE" };
  expect(resolveLineageSsa(dataset, atlas)).toEqual({ status: "matched", id: dataset.rows[0]?.ssaId });
  expect(resolveLineageSsa(dataset, { name: "atlas" })).toEqual({ status: "ambiguous" });
  expect(resolveLineageSsa(dataset, { name: "atl", patrimoine: "Patrimoine A" })).toEqual({ status: "unmatched" });
  expect(resolveLineageSsa(dataset, { name: "Boréal" })).toEqual({ status: "matched", id: dataset.rows[2]?.ssaId });
});

it("rejects structurally invalid imports", () => {
  expect(findLineageHeader([["Nom SSA--"]])).toBeNull();
  expect(() => importLineageMatrix([["Nom SSA--"]])).toThrow("Composant Logiciel");
  expect(() => importLineageMatrix([header, header])).toThrow("Plusieurs lignes");
  expect(() => importLineageMatrix([[...header, "Nom SSA--"]])).toThrow("Plusieurs colonnes");
  expect(() => importLineageMatrix([header, row({ 4: "", 8: "" })])).toThrow("Aucun lien");
});
