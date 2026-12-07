import cytoscape from "cytoscape";
import type { Core, ElementDefinition } from "cytoscape";
import type { GraphRenderer, GraphScene, Selection } from "../ports/graph-renderer";

const COLORS = ["#2563a6", "#a46a23", "#517f63", "#7655a8", "#a84251", "#527984"];

export function categoryColor(category: string): string {
  if (category === "synchronous") return COLORS[0]!;
  if (category === "asynchronous") return COLORS[1]!;
  if (category === "unknown" || category === "Non renseigné") return "#687687";
  let hash = 0;
  for (const char of category) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return COLORS[hash % COLORS.length]!;
}

export function synchronize(core: Core, scene: GraphScene): boolean {
  const next = new Map<string, ElementDefinition>();
  for (const node of scene.nodes)
    next.set("n:" + node.id, {
      group: "nodes",
      data: { id: "n:" + node.id, key: node.id, label: node.label, color: categoryColor(node.type) },
    });
  for (const edge of scene.edges)
    next.set("e:" + edge.id, {
      group: "edges",
      data: {
        id: "e:" + edge.id,
        key: edge.id,
        source: "n:" + edge.source,
        target: "n:" + edge.target,
        label: scene.labels ? edge.label : "",
        color: categoryColor(edge.category),
        line: edge.exchange === "asynchronous" ? "dashed" : "solid",
      },
    });
  let added = false;
  core.batch(() => {
    core
      .elements()
      .filter((element) => !next.has(element.id()))
      .remove();
    for (const [id, definition] of next) {
      const current = core.getElementById(id);
      if (
        current.length &&
        current.isEdge() &&
        (current.source().id() !== definition.data.source || current.target().id() !== definition.data.target)
      ) {
        current.remove();
        core.add(definition);
      } else if (current.length) current.data(definition.data);
      else {
        core.add(definition);
        if (definition.group === "nodes") added = true;
      }
    }
  });
  return added;
}

export function createCytoscapeRenderer(container: HTMLElement): GraphRenderer {
  const core = cytoscape({
    container,
    elements: [],
    minZoom: 0.03,
    maxZoom: 4,
    style: [
      {
        selector: "node",
        style: {
          label: "data(label)",
          "background-color": "data(color)",
          shape: "round-rectangle",
          width: 100,
          height: 36,
          color: "#ffffff",
          "font-size": 10,
          "text-wrap": "ellipsis",
          "text-max-width": "92px",
          "text-valign": "center",
          "text-halign": "center",
        },
      },
      {
        selector: "edge",
        style: {
          label: "data(label)",
          width: 1.5,
          "line-color": "data(color)",
          "target-arrow-color": "data(color)",
          "target-arrow-shape": "triangle",
          "line-style": "solid",
          "curve-style": "bezier",
          "font-size": 9,
          "text-background-color": "#ffffff",
          "text-background-opacity": 0.85,
        },
      },
      { selector: 'edge[line = "dashed"]', style: { "line-style": "dashed" } },
      { selector: ":selected", style: { "overlay-color": "#24476c", "overlay-opacity": 0.2, "overlay-padding": 5 } },
    ],
  });
  let lastLayout = "";
  let select: (selection: Selection | null) => void = () => undefined;
  core.on("tap", "node, edge", (event) =>
    select({
      kind: event.target.isNode() ? "node" : "flow",
      id: String(event.target.data("key")),
    }),
  );
  core.on("tap", (event) => {
    if (event.target === core) select(null);
  });
  return {
    update(scene) {
      core.resize();
      const added = synchronize(core, scene);
      if ((added || lastLayout !== scene.layout) && core.nodes().length) {
        core.layout({ name: scene.layout, animate: false, fit: true, padding: 28 }).run();
      }
      lastLayout = scene.layout;
    },
    onSelect(callback) {
      select = callback;
    },
    onZoom(callback) {
      core.on("zoom", () => callback(core.zoom()));
      callback(core.zoom());
    },
    fit() {
      core.resize();
      core.fit(undefined, 25);
    },
    zoom(factor) {
      const level = Math.min(4, Math.max(0.03, core.zoom() * factor));
      core.zoom({ level, renderedPosition: { x: core.width() / 2, y: core.height() / 2 } });
    },
    async png() {
      const blob = await core.png({ output: "blob-promise", full: true, bg: "#ffffff", scale: 2 });
      return new Uint8Array(await blob.arrayBuffer());
    },
  };
}
