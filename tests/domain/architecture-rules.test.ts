import { expect, it } from "vitest";
import {
  assignArchitectureRules,
  architectureAxisNameConflict,
  customArchitectureGrid,
  decodeArchitectureProfile,
  defaultArchitectureGrid,
  decodeArchitectureRules,
  defaultArchitecturePlacement,
} from "../../src/flow-exploration/domain/architecture-rules";

it("matches literal names and technical identifiers, with the first matching rule taking priority", () => {
  const bff = { name: "Régie - BFF", technicalName: "regie-ui" };
  const batch = { name: "Traitement", technicalName: "JOB.[ARCHIVÉ]" };
  const other = { name: "Redevance", technicalName: "JOB-XARCHIVE" };
  const specific = { text: " régie BFF ", row: 2, column: "internal" } as const;
  const rules = decodeArchitectureRules([
    specific,
    { text: " BFF ", row: 2, column: "internal" },
    { text: "REGIE", row: 1, column: "external" },
    { text: ".[archive]", row: 4, column: "batch" },
  ]);
  expect(assignArchitectureRules([bff, batch, other], rules)).toEqual(
    new Map([
      [bff, 1],
      [batch, 3],
    ]),
  );
  expect(assignArchitectureRules([bff], [...rules].reverse()).get(bff)).toBe(1);
  expect(assignArchitectureRules([bff], [{ ...specific, text: "" }]).size).toBe(0);
  expect(defaultArchitecturePlacement("eip")).toEqual({ row: 5, column: "internal" });
  expect(defaultArchitecturePlacement("batch")).toEqual({ row: 4, column: "batch" });
});

it("validates stored rules without silently moving a component to an invented cell", () => {
  const valid = { text: " CAT ", row: 7, column: "boundary" };
  expect(decodeArchitectureRules([valid])).toEqual([{ ...valid, text: "CAT" }]);
  for (const bad of [
    null,
    {},
    [{ ...valid, row: 8 }],
    [{ ...valid, row: 0.1 }],
    [{ ...valid, column: "__proto__" }],
    [{ ...valid, text: " " }],
    [{ ...valid, text: "x".repeat(121) }],
    Array(51).fill(valid),
  ])
    expect(() => decodeArchitectureRules(bad)).toThrow();
});

it("retains standard coordinates and validates custom axes, labels and rule references", () => {
  const rows = [...defaultArchitectureGrid.rows];
  rows.splice(2, 0, { id: 8, label: "Intermédiaire" });
  const columns = [{ id: "custom-1", label: "Partenaires" } as const, ...defaultArchitectureGrid.columns];
  const rule = { text: "X", row: 8, column: "custom-1" };
  expect(decodeArchitectureProfile({ rows, columns, rules: [rule] })).toEqual({ rows, columns, rules: [rule] });
  const edited = {
    rows: [...rows].reverse().map((row) => (row.id === 7 ? { ...row, label: "Stockage" } : row)),
    columns,
    rules: [rule],
  };
  expect(decodeArchitectureProfile(edited)).toEqual(edited);
  expect(customArchitectureGrid(defaultArchitectureGrid)).toBe(false);
  expect(
    customArchitectureGrid({ ...defaultArchitectureGrid, rows: [...defaultArchitectureGrid.rows].reverse() }),
  ).toBe(true);
  expect(
    customArchitectureGrid({
      ...defaultArchitectureGrid,
      columns: defaultArchitectureGrid.columns.map((column) =>
        column.id === "internal" ? { ...column, label: "Interne" } : column,
      ),
    }),
  ).toBe(true);
  expect(() => decodeArchitectureProfile({ rows, columns, rules: [{ ...rule, column: "custom-2" }] })).toThrow();
  expect(() => decodeArchitectureProfile({ rows, columns: [...columns, columns[0]], rules: [] })).toThrow();
  expect(() => decodeArchitectureProfile({ rows: [{ id: 9, label: "Front" }, ...rows], columns, rules: [] })).toThrow();
  expect(() => decodeArchitectureProfile({ rows: rows.slice(0, -1), columns, rules: [] })).toThrow();
  expect(() => decodeArchitectureProfile({ columns, rules: [] })).toThrow();
  expect(architectureAxisNameConflict(columns, " Pàrtenaires ")).toBe(true);
  expect(architectureAxisNameConflict(columns, "Intégrations")).toBe(false);
});
