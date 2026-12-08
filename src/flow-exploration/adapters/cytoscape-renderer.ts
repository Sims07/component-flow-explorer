import cytoscape from "cytoscape";
import type { Core, ElementDefinition } from "cytoscape";
import type { GraphRenderer, GraphScene, Selection } from "../ports/graph-renderer";
import { attachOverview } from "./graph-overview";
import { architecturePositions } from "./architecture-layout";
import { componentShapeStyles, componentSymbol } from "./component-shapes";
import { kindLabels } from "../domain/component-kind";
import type { ComponentKind } from "../domain/component-kind";

const COLORS = ["#2563a6", "#a46a23", "#517f63", "#7655a8", "#a84251", "#527984"];

export function categoryColor(category: string): string {
  if (category === "synchronous") return COLORS[0]!;
  if (category === "asynchronous") return COLORS[1]!;
  if (category === "unknown" || category === "Non renseigné") return "#687687";
  let hash = 0;
  for (const char of category) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return COLORS[hash % COLORS.length]!;
}

export function architectureKindColor(kind: ComponentKind): string {
  return categoryColor(kind === "generic" ? "Non renseigné" : kindLabels[kind]);
}

const actorSymbol = componentSymbol("actor", architectureKindColor("actor"));

export function wheelFactor(delta: number, mode: number, precision: boolean, viewportHeight: number): number {
  const pixels = delta * (mode === 1 ? 16 : mode === 2 ? viewportHeight : 1);
  return Math.exp(-Math.max(-240, Math.min(240, pixels)) * (precision ? 0.0023 : 0.0069));
}

export function highlightSelection(core: Core, selection: Selection | null, upstream = false): void {
  core.batch(() => {
    core.elements().removeClass("dimmed");
    if (!selection) return;
    const target = core.getElementById((selection.kind === "node" ? "n:" : "e:") + selection.id);
    if (!target.length) return;
    const related =
      selection.kind === "flow"
        ? target.union(target.connectedNodes())
        : upstream
          ? // Predecessors follows only incoming edges on this projected graph and visits each element once.
            target.union(target.predecessors())
          : target.closedNeighborhood();
    core.elements().difference(related).addClass("dimmed");
  });
}

export function synchronize(core: Core, scene: GraphScene): boolean {
  const next = new Map<string, ElementDefinition>();
  for (const node of scene.nodes)
    next.set("n:" + node.id, {
      group: "nodes",
      data: {
        id: "n:" + node.id,
        key: node.id,
        label: node.label,
        color:
          node.color ??
          (scene.layout === "architecture" && node.kind ? architectureKindColor(node.kind) : categoryColor(node.type)),
        kind: node.kind ?? "generic",
        symbol: node.kind === "actor" ? actorSymbol : "",
      },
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
        color: edge.color ?? categoryColor(edge.category),
        width: Math.min(8, 1.5 + Math.log2(Math.max(1, edge.count ?? 1)) * 1.5),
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

export function createCytoscapeRenderer(
  container: HTMLElement,
  overview: HTMLCanvasElement,
  presentation: "technical" | "macro" = "technical",
): GraphRenderer {
  const macro = presentation === "macro";
  const core = cytoscape({
    container,
    elements: [],
    minZoom: 0.03,
    maxZoom: 4,
    ...(macro ? { pixelRatio: Math.max(1.5, container.ownerDocument.defaultView?.devicePixelRatio || 1) } : {}),
    style: [
      {
        selector: "node",
        style: {
          label: "data(label)",
          "background-color": "data(color)",
          shape: "round-rectangle",
          width: macro ? 154 : 100,
          height: macro ? 54 : 36,
          color: "#ffffff",
          "font-size": macro ? 15 : 10,
          "font-weight": macro ? 600 : 400,
          "min-zoomed-font-size": 8,
          "text-wrap": macro ? "wrap" : "ellipsis",
          "text-max-width": macro ? "136px" : "92px",
          "text-valign": "center",
          "text-halign": "center",
        },
      },
      {
        selector: "edge",
        style: {
          label: "data(label)",
          width: "data(width)",
          "line-color": "data(color)",
          "target-arrow-color": "data(color)",
          "target-arrow-shape": "triangle",
          "line-style": "solid",
          "curve-style": "bezier",
          "font-size": macro ? 12 : 9,
          "min-zoomed-font-size": 7,
          "text-background-color": "#ffffff",
          "text-background-opacity": 0.85,
        },
      },
      ...componentShapeStyles,
      { selector: 'edge[line = "dashed"]', style: { "line-style": "dashed" } },
      { selector: ".dimmed", style: { opacity: 0.12 } },
      { selector: ":selected", style: { "overlay-color": "#24476c", "overlay-opacity": 0.2, "overlay-padding": 5 } },
    ],
  });
  const refreshOverview = attachOverview(core, overview);
  const zoomAt = (factor: number, position: { x: number; y: number }) => {
    const level = Math.min(4, Math.max(0.03, core.zoom() * factor));
    core.zoom({ level, renderedPosition: position });
  };
  container.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      const bounds = container.getBoundingClientRect();
      zoomAt(wheelFactor(event.deltaY, event.deltaMode, event.shiftKey || event.ctrlKey, bounds.height), {
        x: event.clientX - bounds.left,
        y: event.clientY - bounds.top,
      });
    },
    { capture: true, passive: false },
  );
  core.on("dbltap", "node", (event) => {
    const node = event.target;
    core.zoom({ level: Math.max(core.zoom(), 1), position: node.position() });
    core.center(node);
  });
  let lastLayout = "";
  let lastArchitecture = "";
  const fitArchitecture = () => {
    const bounds = core.elements().boundingBox();
    if (!core.nodes().length || !core.width() || !core.height()) return;
    const availableWidth = core.width();
    const mapBounds = overview.getBoundingClientRect();
    const visibleHeight =
      mapBounds.height > 0
        ? Math.min(core.height(), mapBounds.top - container.getBoundingClientRect().top)
        : core.height();
    const availableHeight = visibleHeight > 72 ? visibleHeight : core.height();
    const padding = 28;
    const zoom = Math.max(
      core.minZoom(),
      Math.min(
        core.maxZoom(),
        (availableWidth - padding * 2) / Math.max(1, bounds.w),
        (availableHeight - padding * 2) / Math.max(1, bounds.h),
      ),
    );
    core.viewport({
      zoom,
      pan: {
        x: availableWidth / 2 - (bounds.x1 + bounds.w / 2) * zoom,
        y: availableHeight / 2 - (bounds.y1 + bounds.h / 2) * zoom,
      },
    });
  };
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
    kindIcon: (kind) => componentSymbol(kind, architectureKindColor(kind)),
    update(scene) {
      core.resize();
      const added = synchronize(core, scene);
      if (scene.layout === "architecture") {
        const key = JSON.stringify(scene.nodes.map(({ id, kind }) => [id, kind]));
        if (core.nodes().length && (lastLayout !== scene.layout || lastArchitecture !== key)) {
          const positions = architecturePositions(scene.nodes);
          core
            .layout({
              name: "preset",
              positions: Object.fromEntries(positions),
              animate: false,
              fit: false,
            })
            .run();
          fitArchitecture();
        }
        lastArchitecture = key;
      } else if ((added || lastLayout !== scene.layout) && core.nodes().length) {
        core
          .layout({
            name: scene.layout,
            animate: false,
            fit: true,
            padding: 28,
            ...(macro && scene.layout === "breadthfirst" ? { directed: true } : {}),
          })
          .run();
      }
      lastLayout = scene.layout;
      refreshOverview();
    },
    onSelect(callback) {
      select = callback;
    },
    onZoom(callback) {
      core.on("zoom", () => callback(core.zoom()));
      callback(core.zoom());
    },
    highlight(selection, traceArchitectureCallers) {
      highlightSelection(core, selection, traceArchitectureCallers === true && lastLayout === "architecture");
    },
    resize() {
      core.resize();
      refreshOverview();
    },
    fit() {
      core.resize();
      if (lastLayout === "architecture") fitArchitecture();
      else core.fit(undefined, 25);
    },
    zoom(factor) {
      zoomAt(factor, { x: core.width() / 2, y: core.height() / 2 });
    },
    async png() {
      const blob = await core.png({ output: "blob-promise", full: true, bg: "#ffffff", scale: 2 });
      return new Uint8Array(await blob.arrayBuffer());
    },
  };
}
