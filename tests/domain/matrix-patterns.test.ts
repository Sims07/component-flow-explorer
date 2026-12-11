import { expect, it } from "vitest";
import { matrixPatterns } from "../../src/flow-exploration/domain/matrix-patterns";
import { matrixData } from "../../src/flow-exploration/domain/matrix";
import type { DependencyGraph } from "../../src/flow-exploration/domain/model";
import { analyzeTopology } from "../../src/flow-exploration/domain/topology";

function rows(...pairs: string[]) {
  const result = new Map<string, Map<string, number[]>>();
  for (const label of pairs) {
    const [source, target] = label.split(":") as [string, string];
    const row = result.get(source) ?? new Map<string, number[]>();
    row.set(target, [...(row.get(target) ?? []), 1]);
    result.set(source, row);
  }
  return result;
}

it("gives a real directed witness for the visible component cycle and reports only mirrored links on aggregates", () => {
  const axis = ["A", "B", "C", "D"];
  const links = rows("A:B", "B:C", "C:A", "D:D");
  expect(matrixPatterns(axis, links, false)).toEqual([
    {
      kind: "cycle",
      size: 3,
      evidence: [
        { source: "A", target: "B" },
        { source: "B", target: "C" },
        { source: "C", target: "A" },
      ],
    },
  ]);
  expect(matrixPatterns(axis, links, true)).toEqual([]);
  expect(matrixPatterns(axis, rows("A:B", "B:A"), true)[0]?.kind).toBe("reciprocal");
});

it("counts distinct callers, not parallel contracts, ignores diagonal cells and detects separated blocks", () => {
  const axis = ["A", "B", "C", "D", "E", "F", "G"];
  expect(matrixPatterns(axis, rows("A:B", "A:B", "A:B", "B:B"), false)).toEqual([]);
  const result = matrixPatterns(axis, rows("A:D", "B:D", "B:D", "C:D", "D:D", "E:F", "G:G"), false);
  expect(result).toEqual([
    {
      kind: "hub",
      node: "D",
      axis: "column",
      neighbors: 3,
      evidence: [
        { source: "A", target: "D" },
        { source: "B", target: "D" },
        { source: "C", target: "D" },
      ],
    },
    {
      kind: "blocks",
      count: 2,
      evidence: [
        { source: "A", target: "D" },
        { source: "E", target: "F" },
      ],
    },
    {
      kind: "triangle",
      side: "above",
      pairs: 4,
      evidence: [
        { source: "A", target: "D" },
        { source: "B", target: "D" },
        { source: "C", target: "D" },
      ],
    },
  ]);
  expect(matrixPatterns(axis, rows("D:A", "D:B", "D:C"), false)[0]).toMatchObject({ kind: "hub", axis: "row" });
});

it("attributes the triangle to the current shared order rather than inventing an architecture", () => {
  const axis = ["A", "B", "C", "D", "E"];
  const links = rows("A:B", "B:C", "C:D", "D:E");
  expect(matrixPatterns(axis, links, false)[0]).toMatchObject({ kind: "triangle", side: "above", pairs: 4 });
  expect(matrixPatterns([...axis].reverse(), links, false)[0]).toMatchObject({ kind: "triangle", side: "below" });
  expect(matrixPatterns(["B", "A", "C", "D", "E"], links, false)).toEqual([]);
});

it("recomputes cycle evidence on the matrix measurement, not on all unfiltered contracts", () => {
  const graph: DependencyGraph = {
    components: ["A", "B"].map((id) => ({ id, name: id, technicalName: id })),
    flows: [
      { id: "1", name: "Aller", source: "A", target: "B", exchange: "synchronous" },
      { id: "2", name: "Retour", source: "B", target: "A", exchange: "asynchronous" },
    ],
  };
  const topology = analyzeTopology(graph);
  const all = matrixData(graph, topology, false, "all", "topology");
  const sync = matrixData(graph, topology, false, "synchronous", "topology");
  expect(
    matrixPatterns(
      all.nodes.map(({ id }) => id),
      all.rows,
      false,
    )[0]?.kind,
  ).toBe("cycle");
  expect(
    matrixPatterns(
      sync.nodes.map(({ id }) => id),
      sync.rows,
      false,
    ),
  ).toEqual([]);
});
