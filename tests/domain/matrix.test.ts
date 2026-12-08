import { expect, it } from "vitest";
import { syntheticDataset } from "../../src/flow-exploration/application/example";
import { matrixData } from "../../src/flow-exploration/domain/matrix";
import { analyzeTopology } from "../../src/flow-exploration/domain/topology";

it("keeps both axes ordered alike and preserves exact filtered flows and totals", () => {
  const { graph } = syntheticDataset();
  const topology = analyzeTopology(graph);
  const all = matrixData(graph, topology, false, "all", "topology");
  expect(all.nodes.map((node) => node.id)).toEqual(topology.groups.flatMap((group) => group.members));
  expect(all.total).toBe(5);
  expect([...all.incoming.values()].reduce((a, b) => a + b, 0)).toBe(5);
  expect([...all.outgoing.values()].reduce((a, b) => a + b, 0)).toBe(5);
  const sync = matrixData(graph, topology, false, "synchronous", "name");
  expect(sync.nodes.map((node) => node.label)).toEqual([
    "Dossiers - Composant",
    "Notifications - Composant",
    "Portail - Front",
    "Référentiel - Composant",
    "Stockage - Composant",
  ]);
  expect(sync.total).toBe(2);
  const source = "technical:DEMO_Portail";
  const target = "technical:DEMO_Dossiers";
  expect(
    sync.rows
      .get(source)
      ?.get(target)
      ?.map((flow) => flow.name),
  ).toEqual(["Consultation"]);
  expect(sync.cycleOf.get(source)).toBe(sync.cycleOf.get(target));
  expect(sync.cycleOf.has("technical:DEMO_Stockage")).toBe(false);
  const ranked = matrixData(graph, topology, false, "all", "volume");
  expect(ranked.nodes[0]?.label).toBe("Dossiers - Composant");
});

it("retains internal group flows without declaring group cycles", () => {
  const { graph } = syntheticDataset();
  const topology = analyzeTopology(graph);
  const group = topology.groups[0]!;
  const matrix = matrixData(graph, topology, true, "asynchronous", "volume");
  expect(matrix.rows.get(group.id)?.get(group.id)).toHaveLength(3);
  expect(matrix.incoming.get(group.id)).toBe(3);
  expect(matrix.outgoing.get(group.id)).toBe(3);
  expect(matrix.total).toBe(3);
  expect(matrix.cycleOf.size).toBe(0);
  expect(matrixData(graph, topology, true, "unknown", "name").total).toBe(0);
});

it("breaks ties deterministically and preserves reciprocal, parallel and self-directed contracts", () => {
  const graph = {
    components: [
      { id: "a", name: "Service", technicalName: "A" },
      { id: "b", name: "Service", technicalName: "B" },
      { id: "c", name: "", technicalName: "C" },
    ],
    flows: [
      { id: "1", name: "First", source: "a", target: "b", exchange: "synchronous" as const },
      { id: "2", name: "Second", source: "a", target: "b", exchange: "unknown" as const },
      { id: "3", name: "Reverse", source: "b", target: "a", exchange: "asynchronous" as const },
      { id: "4", name: "Loop", source: "c", target: "c", exchange: "unknown" as const },
    ],
  };
  const topology = analyzeTopology(graph, 1);
  const all = matrixData(graph, topology, false, "all", "volume");
  expect(all.nodes.map((node) => node.id)).toEqual(["a", "b", "c"]);
  expect(all.rows.get("a")?.get("b")).toHaveLength(2);
  expect(all.rows.get("b")?.get("a")).toHaveLength(1);
  expect(all.rows.get("c")?.get("c")).toHaveLength(1);
  expect(all.incoming.get("c")).toBe(1);
  expect(all.outgoing.get("c")).toBe(1);
  const grouped = matrixData(graph, topology, true, "unknown", "name");
  expect(grouped.rows.get("group:a")?.get("group:b")).toHaveLength(1);
  expect(grouped.rows.get("group:c")?.get("group:c")).toHaveLength(1);
  expect(grouped.total).toBe(2);
});
