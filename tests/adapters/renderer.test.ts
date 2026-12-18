import { cardStyle } from "../../src/flow-exploration/adapters/component-card";
import { expect, it } from "vitest";
import cytoscape from "cytoscape";
import {
  categoryColor,
  applyEdgeRouting,
  architectureKindColor,
  highlightSelection,
  synchronize,
  wheelFactor,
} from "../../src/flow-exploration/adapters/cytoscape-renderer";
import { architecturePositions } from "../../src/flow-exploration/adapters/architecture-layout";
import { componentShapeStyles, componentSymbol } from "../../src/flow-exploration/adapters/component-shapes";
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
  highlightSelection(core, { kind: "node", id: "c" }, false, ["ab", "not-in-the-projection"]);
  expect(core.edges(".followed-flow").map((item) => item.id())).toEqual(["e:ab"]);
  expect(core.elements(".dimmed")).toHaveLength(0);
  highlightSelection(core, { kind: "flow", id: "bc" });
  expect(core.edges(".followed-flow")).toHaveLength(0);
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

it("places BFF and AM Gateway in distinct bands between fronts and services", () => {
  const sceneNodes = [
    { id: "actor", label: "Acteur", type: "", kind: "actor" },
    { id: "external", label: "Acteur externe", type: "", kind: "external-actor" },
    { id: "front", label: "Front", type: "", kind: "front" },
    { id: "bff", label: "BFF", type: "", kind: "bff" },
    { id: "gateway", label: "AM Gateway", type: "", kind: "am-gateway" },
    { id: "api", label: "API", type: "", kind: "service" },
    { id: "eip", label: "EIP", type: "", kind: "eip" },
    { id: "esb", label: "DESIR", type: "", kind: "esb" },
    { id: "batch", label: "Batch", type: "", kind: "batch" },
    { id: "unknown", label: "Inconnu", type: "" },
    { id: "topic", label: "Topic", type: "", kind: "topic" },
    { id: "bdd", label: "BDD", type: "", kind: "database" },
  ] satisfies GraphScene["nodes"];
  const positions = architecturePositions(sceneNodes);
  expect(positions.get("n:actor")!.y).toBeLessThan(positions.get("n:front")!.y);
  expect(positions.get("n:external")!.y).toBe(positions.get("n:actor")!.y);
  expect(positions.get("n:front")!.y).toBeLessThan(positions.get("n:bff")!.y);
  expect(positions.get("n:bff")!.y).toBeLessThan(positions.get("n:gateway")!.y);
  expect(positions.get("n:gateway")!.y).toBeLessThan(positions.get("n:api")!.y);
  expect(positions.get("n:api")!.y).toBe(positions.get("n:eip")!.y);
  expect(positions.get("n:eip")!.y).toBe(positions.get("n:unknown")!.y);
  expect(positions.get("n:eip")!.y).toBe(positions.get("n:batch")!.y);
  expect(positions.get("n:topic")!.y).toBeGreaterThan(positions.get("n:api")!.y);
  expect(positions.get("n:topic")!.y).toBe(positions.get("n:bdd")!.y);
  expect(architecturePositions([...sceneNodes].reverse())).toEqual(positions);
  const large = Array.from({ length: 2000 }, (_, i) => ({ id: String(i), label: String(i), type: "" }));
  const coordinates = [...architecturePositions(large).values()].map(({ x, y }) => x + ":" + y);
  expect(new Set(coordinates).size).toBe(2000);
});

it("uses two oriented cylinder polygons and a dedicated EIP shape without changing link directions", () => {
  const core = cytoscape({ headless: true, styleEnabled: true, style: componentShapeStyles });
  synchronize(core, {
    nodes: [
      { id: "in", label: "Topic amont", type: "Topic", kind: "topic" },
      { id: "router", label: "EIP", type: "EIP", kind: "eip" },
      { id: "out", label: "Topic aval", type: "Topic", kind: "topic" },
      { id: "store", label: "BDD", type: "Base de données", kind: "database" },
      { id: "actor", label: "Acteur", type: "Acteur", kind: "actor" },
      { id: "external", label: "Ext_SI", type: "Acteur externe", kind: "external-actor" },
      { id: "bff", label: "BFF", type: "Backend for Frontend (BFF)", kind: "bff" },
      { id: "batch", label: "Batch", type: "Batch / traitement", kind: "batch" },
    ],
    edges: [
      {
        id: "consume",
        source: "in",
        target: "router",
        label: "Consomme",
        exchange: "asynchronous",
        category: "broker",
      },
      {
        id: "publish",
        source: "router",
        target: "out",
        label: "Produit",
        exchange: "asynchronous",
        category: "broker",
      },
    ],
    layout: "architecture",
    labels: true,
  });
  const topic = core.getElementById("n:in");
  const database = core.getElementById("n:store");
  expect(topic.style("shape")).toBe("polygon");
  expect(database.style("shape")).toBe("polygon");
  expect(topic.style("shape-polygon-points")).not.toBe(database.style("shape-polygon-points"));
  expect(topic.style("background-image")).not.toBe(database.style("background-image"));
  const actor = core.getElementById("n:actor");
  const actorIcon = componentSymbol("actor", architectureKindColor("actor"));
  expect(actor.data("symbol")).toBe(actorIcon);
  expect(actor.style("background-opacity")).toBe("0");
  expect(actor.style("text-valign")).toBe("bottom");
  expect(decodeURIComponent(actorIcon)).toContain("<circle");
  expect(decodeURIComponent(actorIcon)).toContain("<path");
  expect(core.getElementById("n:external").style("shape")).toBe("round-diamond");
  expect(core.getElementById("n:bff").style("shape")).toBe("round-tag");
  expect(core.getElementById("n:batch").style("shape")).toBe("cut-rectangle");
  expect(core.getElementById("n:router").style("shape")).toBe("hexagon");
  expect(core.getElementById("e:consume").target().id()).toBe("n:router");
  expect(core.getElementById("e:publish").source().id()).toBe("n:router");
  expect(core.edges()).toHaveLength(2);
  core.destroy();
});

it("uses the same architecture type palette for overrides and swatches", () => {
  const core = cytoscape({ headless: true });
  synchronize(core, {
    nodes: [{ id: "external", label: "Partenaire", type: "Système externe", kind: "external-actor" }],
    edges: [],
    labels: false,
    layout: "architecture",
  });
  const color = architectureKindColor("external-actor");
  expect(core.getElementById("n:external").data("color")).toBe(color);
  expect(decodeURIComponent(componentSymbol("external-actor", color))).toContain('fill="' + color + '"');
  expect(componentSymbol("topic", color)).not.toBe(componentSymbol("database", color));
  core.destroy();
});

it("renders an ESB as a turquoise barrel with a dedicated routing glyph", () => {
  const core = cytoscape({ headless: true, styleEnabled: true, style: componentShapeStyles });
  synchronize(core, {
    nodes: [{ id: "bus", label: "DESIR", type: "ESB", kind: "esb" }],
    edges: [],
    layout: "grid",
    labels: true,
  });
  const bus = core.getElementById("n:bus");
  expect(bus.style("shape")).toBe("barrel");
  expect(bus.data("paper")).not.toBe(bus.data("ink"));
  expect(bus.data("color")).toBe(architectureKindColor("esb"));
  expect(decodeURIComponent(bus.data("symbol"))).toContain("M18 29H35");
  expect(decodeURIComponent(componentSymbol("esb", architectureKindColor("esb")))).toContain("M18 29H35");
  core.destroy();
});

it("routes single links orthogonally without collapsing reciprocal links or loops", () => {
  const core = cytoscape({ headless: true });
  const scene: GraphScene = {
    nodes: ["a", "b", "c"].map((id) => ({ id, label: id, type: "Service" })),
    edges: [
      { id: "ab", source: "a", target: "b" },
      { id: "ba", source: "b", target: "a" },
      { id: "bc", source: "b", target: "c" },
      { id: "aa", source: "a", target: "a" },
    ].map((edge) => ({ ...edge, label: edge.id, category: "unknown", exchange: "unknown" })),
    layout: "architecture",
    labels: true,
  };
  synchronize(core, scene);
  const position = core.getElementById("n:a").position();
  applyEdgeRouting(core, "orthogonal");
  expect(core.edges(".orthogonal").map((edge) => edge.id())).toEqual(["e:bc"]);
  synchronize(core, { ...scene, edges: scene.edges.filter(({ id }) => id !== "ba") });
  applyEdgeRouting(core, "orthogonal");
  expect(core.edges(".orthogonal").map((edge) => edge.id())).toEqual(["e:ab", "e:bc"]);
  expect(core.getElementById("n:a").position()).toEqual(position);
  applyEdgeRouting(core, "direct");
  expect(core.edges(".orthogonal")).toHaveLength(0);
  expect(core.getElementById("e:ab").target().id()).toBe("n:b");
  core.destroy();
});

it("counts each visible exchange once on cards and curves only isolated links", () => {
  const core = cytoscape({ headless: true });
  const scene: GraphScene = {
    cards: true,
    layout: "grid",
    labels: false,
    nodes: ["a", "b", "c"].map((id) => ({ id, label: "private-" + id, type: "Service" })),
    edges: ["aa", "ab", "ba", "bc"].map((id) => ({
      id,
      source: id.charAt(0),
      target: id.charAt(1),
      label: id,
      exchange: "synchronous",
      category: "synchronous",
    })),
  };
  synchronize(core, scene);
  const artwork = () => decodeURIComponent(core.getElementById("n:a").data("artwork"));
  expect(artwork()).toContain("3 flux");
  expect(artwork()).not.toContain("private");
  applyEdgeRouting(core, "curved");
  expect(core.edges(".curved").map((item) => item.id())).toEqual(["e:bc"]);
  highlightSelection(core, { kind: "node", id: "a" });
  expect(core.elements(".focal").map((item) => item.id())).toEqual(["n:a"]);
  expect(core.edges(".illuminated")).toHaveLength(3);
  highlightSelection(core, null);
  expect(core.elements(".focal, .illuminated")).toHaveLength(0);
  synchronize(core, { ...scene, edges: scene.edges.slice(0, 1) });
  expect(artwork()).toContain("1 flux");
  applyEdgeRouting(core, "direct");
  expect(core.edges(".curved")).toHaveLength(0);
  core.destroy();
});

it("centres the actor label on its opaque card and restores the standalone silhouette in Architecture", () => {
  const core = cytoscape({ headless: true, styleEnabled: true, style: [...componentShapeStyles, cardStyle] });
  const scene: GraphScene = {
    nodes: [{ id: "a", label: "Client", type: "Acteur", kind: "actor" }],
    edges: [],
    layout: "architecture",
    labels: false,
  };
  synchronize(core, { ...scene, cards: true });
  const actor = core.getElementById("n:a");
  expect(actor.style("text-valign")).toBe("center");
  expect(actor.style("background-opacity")).toBe("1");
  synchronize(core, scene);
  expect(actor.style("text-valign")).toBe("bottom");
  expect(actor.style("background-opacity")).toBe("0");
  core.destroy();
});
