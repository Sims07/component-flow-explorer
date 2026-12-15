import { expect, it } from "vitest";
import {
  assignArchitectureRules,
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
