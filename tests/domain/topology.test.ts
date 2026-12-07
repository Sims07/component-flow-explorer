import { expect, it } from "vitest";
import { buildGraph } from "../../src/flow-exploration/domain/graph";
import { analyzeTopology, dependencyMatrix, groupGraph } from "../../src/flow-exploration/domain/topology";

function graph(pairs: readonly (readonly [string, string])[]) {
  return buildGraph(
    pairs.map(([source, target], index) => ({
      id: String(index),
      name: "Flux fictif " + index,
      caller: { name: source, technicalName: source },
      callee: { name: target, technicalName: target },
      exchange: "S",
    })),
  );
}

it("partitions components deterministically and preserves every directed and parallel flow", () => {
  const data = graph([
    ["A", "B"],
    ["A", "B"],
    ["B", "A"],
    ["B", "C"],
    ["C", "C"],
    ["D", "E"],
  ]);
  const result = analyzeTopology(data, 2);
  expect(result.groups.flatMap((group) => group.members).sort()).toEqual(data.components.map((node) => node.id).sort());
  expect(result.groups.every((group) => group.members.length <= 2)).toBe(true);
  expect(result.edges.flatMap((edge) => edge.flows.map((flow) => flow.id)).sort()).toEqual(
    data.flows.map((flow) => flow.id).sort(),
  );
  expect(
    analyzeTopology({ components: [...data.components].reverse(), flows: [...data.flows].reverse() }, 2).groups,
  ).toEqual(result.groups);
  const local = groupGraph(data, result.groups[0]!);
  expect(
    local.flows.every(
      (flow) =>
        local.components.some((node) => node.id === flow.source) &&
        local.components.some((node) => node.id === flow.target),
    ),
  ).toBe(true);
  expect(() => analyzeTopology(data, 0)).toThrow(RangeError);
  expect(() => analyzeTopology(data, 1.5)).toThrow(RangeError);
});

it("finds reciprocal cycles and self loops but not one-way dependencies", () => {
  const result = analyzeTopology(
    graph([
      ["A", "B"],
      ["B", "A"],
      ["B", "C"],
      ["C", "C"],
      ["D", "E"],
    ]),
  );
  expect(result.cycles).toContainEqual(["technical:A", "technical:B"]);
  expect(result.cycles).toContainEqual(["technical:C"]);
  expect(result.cycles).toHaveLength(2);
  expect(result.metrics.find((item) => item.id === "technical:B")).toEqual({
    id: "technical:B",
    incoming: 1,
    outgoing: 2,
    neighbors: 2,
  });
  expect(analyzeTopology({ components: [], flows: [] })).toEqual({ groups: [], edges: [], metrics: [], cycles: [] });
});

it("builds a sparse directional DSM with parallel counts and diagonal flows", () => {
  const matrix = dependencyMatrix([
    { source: "a", target: "b", count: 2 },
    { source: "a", target: "b", count: 3 },
    { source: "b", target: "a", count: 1 },
    { source: "a", target: "a", count: 4 },
  ]);
  expect(matrix.get("a")?.get("b")).toBe(5);
  expect(matrix.get("b")?.get("a")).toBe(1);
  expect(matrix.get("a")?.get("a")).toBe(4);
  expect(matrix.get("b")?.get("b")).toBeUndefined();
});

it("handles the synthetic stress target without recursion or losing flows", () => {
  const pairs: [string, string][] = Array.from({ length: 10_000 }, (_, i) => [
    String(i % 2000),
    String((i + 1 + Math.floor(i / 2000)) % 2000),
  ]);
  const result = analyzeTopology(graph(pairs));
  expect(result.groups.flatMap((group) => group.members)).toHaveLength(2000);
  expect(result.edges.reduce((sum, edge) => sum + edge.flows.length, 0)).toBe(10_000);
  expect(result.cycles[0]).toHaveLength(2000);
});
