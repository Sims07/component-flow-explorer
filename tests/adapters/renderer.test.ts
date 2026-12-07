import { expect, it } from "vitest";
import cytoscape from "cytoscape";
import {
  categoryColor,
  highlightSelection,
  synchronize,
  wheelFactor,
} from "../../src/flow-exploration/adapters/cytoscape-renderer";
import { overviewTransform } from "../../src/flow-exploration/adapters/graph-overview";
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

it("uses three times the logarithmic zoom speed and normalizes wheel units", () => {
  const fast = wheelFactor(-100, 0, false, 500);
  const precise = wheelFactor(-100, 0, true, 500);
  expect(fast).toBeCloseTo(precise ** 3);
  expect(wheelFactor(100, 0, false, 500)).toBeCloseTo(1 / fast);
  expect(wheelFactor(-1, 1, false, 500)).toBeCloseTo(wheelFactor(-16, 0, false, 500));
  expect(wheelFactor(-1, 2, false, 500)).toBeCloseTo(wheelFactor(-240, 0, false, 500));
});

it("highlights only incident edges and their nodes without changing the graph", () => {
  const core = cytoscape({ headless: true });
  synchronize(core, {
    nodes: ["a", "b", "c"].map((id) => ({ id, label: id, type: "Service" })),
    edges: [
      { id: "ab", source: "a", target: "b", label: "12 flux", exchange: "mixed", category: "Flux", count: 12 },
      { id: "bc", source: "b", target: "c", label: "1 flux", exchange: "mixed", category: "Flux", count: 1 },
    ],
    layout: "grid",
    labels: true,
  });
  expect(core.getElementById("e:ab").data("width")).toBeGreaterThan(core.getElementById("e:bc").data("width"));
  highlightSelection(core, { kind: "node", id: "a" });
  expect(core.elements(".dimmed").map((item) => item.id())).toEqual(["n:c", "e:bc"]);
  highlightSelection(core, { kind: "flow", id: "bc" });
  expect(core.elements(".dimmed").map((item) => item.id())).toEqual(["n:a", "e:ab"]);
  highlightSelection(core, { kind: "node", id: "absent" });
  expect(core.elements(".dimmed")).toHaveLength(0);
  highlightSelection(core, null);
  expect(core.elements()).toHaveLength(5);
  core.destroy();
});

it("fits overview coordinates without changing aspect ratio, including a single node", () => {
  const view = overviewTransform({ x1: -100, y1: 20, w: 200, h: 100 }, 180, 100);
  expect(view.scale).toBeCloseTo(0.84);
  expect(-100 * view.scale + view.x).toBeCloseTo(6);
  expect(20 * view.scale + view.y).toBeCloseTo(8);
  const single = overviewTransform({ x1: 5, y1: 10, w: 0, h: 0 }, 180, 100);
  expect(5 * single.scale + single.x).toBeCloseTo(90);
  expect(10 * single.scale + single.y).toBeCloseTo(50);
});
