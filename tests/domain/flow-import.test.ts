import { expect, it } from "vitest";
import {
  COLUMN,
  HEADERS,
  findHeader,
  getValue,
  headerKey,
  importMatrix,
  numericValue,
} from "../../src/flow-exploration/domain/flow-import";

it("recognizes all 25 columns with accents, spacing and mojibake, preserving raw values", () => {
  const header = HEADERS.map((value) => "  " + value.replaceAll("é", "Ã©").replaceAll("ô", "Ã´") + " ");
  const row = HEADERS.map((_, i) => "raw " + i);
  const data = importMatrix([["title"], header, row]);
  expect(data.matched).toBe(25);
  expect(data.missing).toEqual([]);
  expect(data.rows[0]?.values).toEqual(row);
  expect(data.graph.flows).toHaveLength(1);
  expect(headerKey("Ã‰tat Ã  Ã¨ Ãª")).toBe("etataee");
  expect(getValue({ id: "x", values: [] }, 1)).toBe("");
  expect(findHeader([]).index).toBe(-1);
});

it("reports missing columns and skipped incomplete endpoints without treating blanks as data", () => {
  const data = importMatrix([
    ["Nom", "Appelant", "Appelé"],
    ["A", "a", "b"],
    ["", "", ""],
    ["bad", "a", ""],
  ]);
  expect(data.rows).toHaveLength(1);
  expect(data.skipped).toBe(1);
  expect(data.matched).toBe(3);
  expect(data.missing).toContain(HEADERS[COLUMN.protocol]);
  expect(data.graph.components.map((node) => node.id)).toEqual(["name:a", "name:b"]);
});

it("rejects ambiguous duplicate columns, missing endpoints and empty datasets", () => {
  expect(() => importMatrix([])).toThrow("En-têtes de flux introuvables.");
  expect(() =>
    importMatrix([
      ["Appelant", "Appelé", "Appelé"],
      ["a", "b", "c"],
    ]),
  ).toThrow("Colonnes de flux dupliquées.");
  expect(() =>
    importMatrix([
      ["Nom", "Appelant"],
      ["a", "b"],
    ]),
  ).toThrow("appelé");
  expect(() =>
    importMatrix([
      ["Appelant", "Appelé"],
      ["a", ""],
    ]),
  ).toThrow("Aucun flux");
});

it.each([
  ["0", 0],
  ["1 000,5", 1000.5],
  ["", null],
  ["n/a", null],
  ["-1", null],
  ["1e9", null],
])("preserves missing versus numerical value %s", (value, expected) =>
  expect(numericValue(String(value))).toBe(expected),
);
