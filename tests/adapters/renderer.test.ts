import { expect, it } from "vitest";
import cytoscape from "cytoscape";
import { categoryColor, synchronize } from "../../src/flow-exploration/adapters/cytoscape-renderer";
import type { GraphScene } from "../../src/flow-exploration/ports/graph-renderer";

it("updates nodes and parallel edges incrementally without replacing retained nodes", () => {
  const core = cytoscape({ headless: true });
  const scene: GraphScene = {
    nodes: [
      { id: "a", label: "A", type: "Application" },
      { id: "b", label: "B", type: "Service" },
    ],
    edges: [
      { id: "x", source: "a", target: "b", label: "X", exchange: "asynchronous", category: "asynchronous" },
      { id: "y", source: "a", target: "b", label: "Y", exchange: "synchronous", category: "synchronous" },
    ],
    layout: "cose",
    labels: true,
  };
  expect(synchronize(core, scene)).toBe(true);
  const retained = core.getElementById("n:a");
  expect(core.edges()).toHaveLength(2);
  expect(synchronize(core, { ...scene, edges: scene.edges.slice(0, 1), labels: false })).toBe(false);
  expect(core.getElementById("n:a")[0]).toBe(retained[0]);
  expect(core.edges()).toHaveLength(1);
  expect(core.edges()[0]?.data("label")).toBe("");
  expect(categoryColor("unknown")).toBe(categoryColor("Non renseigné"));
  core.destroy();
});
