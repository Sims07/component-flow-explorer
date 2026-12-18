import { cardArtwork, cardIcon, cardStyle } from "./component-card";
import { incidentCounts } from "../domain/incidence";
import { customArchitectureGrid } from "../domain/architecture-rules";
import cytoscape from "cytoscape";
import type { Core, ElementDefinition } from "cytoscape";
import type {
  EdgeRouting,
  GraphRenderer,
  GraphScene,
  RenderEdge,
  RenderNode,
  Selection,
} from "../ports/graph-renderer";
import { attachOverview } from "./graph-overview";
import { columnLayout } from "./column-layout";
import { architectureLayout, zonedArchitectureLayout, type ArchitectureZone } from "./architecture-layout";
import { componentShapeStyles, componentSymbol, esbRoutingIcon } from "./component-shapes";
import type { ComponentKind } from "../domain/component-kind";
import { fitNodeLabel } from "./node-labels";
import type { FittedNodeLabel } from "./node-labels";

const COLORS = ["#2563a6", "#a46a23", "#517f63", "#7655a8", "#a84251", "#527984"];

export function categoryColor(category: string): string {
  if (category === "synchronous") return COLORS[0]!;
  if (category === "asynchronous") return COLORS[1]!;
  if (category === "unknown" || category === "Non renseigné") return "#687687";
  let hash = 0;
  for (const char of category) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return COLORS[hash % COLORS.length]!;
}

// Graph/legend categories are visual data, kept separate from UI theme tokens.
const architecturePalette: Record<ComponentKind, readonly [fill: string, ink: string]> = {
  actor: ["#f4e9dc", "#80512f"],
  "external-actor": ["#f1e7f2", "#713f70"],
  front: ["#e6ecf1", "#345974"],
  bff: ["#eee9ff", "#6440a0"],
  "am-gateway": ["#f2e5df", "#864c36"],
  service: ["#e0eee4", "#28614a"],
  batch: ["#e9edf7", "#3d5483"],
  eip: ["#f5e8cb", "#795516"],
  esb: ["#cbedea", "#075c58"],
  topic: ["#f2e7ed", "#78415c"],
  database: ["#e5e9e3", "#4e6357"],
  generic: ["#e6edf7", "#425677"],
};

export function architectureKindColor(kind: ComponentKind): string {
  return architecturePalette[kind][1];
}

export function architectureKindFill(kind: ComponentKind): string {
  return architecturePalette[kind][0];
}

const actorSymbol = componentSymbol("actor", architectureKindColor("actor"));
const esbSymbol = esbRoutingIcon(architectureKindColor("esb"));

export function wheelFactor(delta: number, mode: number, precision: boolean, viewportHeight: number): number {
  const pixels = delta * (mode === 1 ? 16 : mode === 2 ? viewportHeight : 1);
  return Math.exp(-Math.max(-240, Math.min(240, pixels)) * (precision ? 0.0023 : 0.0069));
}

export function highlightSelection(
  core: Core,
  selection: Selection | null,
  upstream = false,
  openedFlowIds: readonly string[] = [],
): void {
  core.batch(() => {
    core.elements().removeClass("dimmed illuminated focal followed-flow");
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
    const followed = core.collection();
    for (const id of openedFlowIds) followed.merge(core.getElementById("e:" + id));
    const trail = followed.edges();
    const highlighted = related.union(trail).union(trail.connectedNodes());
    target.addClass("focal");
    related.edges().addClass("illuminated");
    trail.addClass("illuminated followed-flow");
    core.elements().difference(highlighted).addClass("dimmed");
  });
}

// In either direction, multiple edges between the same endpoints share one bundle.
function edgePair({ source, target }: RenderEdge): string {
  return JSON.stringify(source < target ? [source, target] : [target, source]);
}

export function applyEdgeRouting(core: Core, routing: EdgeRouting): void {
  core.batch(() => {
    core.edges(".orthogonal, .curved").removeClass("orthogonal curved");
    if (routing !== "direct") core.edges("[routable = 1]").addClass(routing);
  });
}

export function synchronize(
  core: Core,
  scene: GraphScene,
  fitLabel?: (node: RenderNode, layout: GraphScene["layout"], card?: boolean) => FittedNodeLabel,
): boolean {
  const next = new Map<string, ElementDefinition>();
  const counts = scene.cards ? incidentCounts(scene.edges) : undefined;
  for (const node of scene.nodes) {
    const kind = node.kind ?? "generic";
    const fitted = node.aggregate ? undefined : fitLabel?.(node, scene.layout, scene.cards);
    next.set("n:" + node.id, {
      group: "nodes",
      data: {
        id: "n:" + node.id,
        key: node.id,
        label: fitted?.text ?? node.label,
        fullLabel: node.label,
        card: counts ? 1 : 0,
        artwork: counts
          ? cardArtwork(kind, counts.get(node.id) ?? 0, architectureKindColor(kind), architectureKindFill(kind))
          : "",
        labelClipped: fitted?.clipped ?? false,
        labelSize: fitted?.size ?? 10,
        aggregate: node.aggregate ? 1 : 0,
        darkText: node.aggregate && scene.layout !== "architecture" ? 1 : 0,
        color:
          node.color ??
          ((scene.layout === "architecture" || node.kind === "esb") && node.kind
            ? architectureKindColor(node.kind)
            : categoryColor(node.type)),
        kind: node.kind ?? "generic",
        architecture: scene.layout === "architecture" ? 1 : 0,
        paper: architectureKindFill(node.kind ?? "generic"),
        ink: architectureKindColor(node.kind ?? "generic"),
        symbol: node.kind === "actor" ? actorSymbol : node.kind === "esb" ? esbSymbol : "",
      },
    });
  }
  const bundles = new Map<string, number>();
  for (const edge of scene.edges) {
    const pair = edgePair(edge);
    bundles.set(pair, (bundles.get(pair) ?? 0) + 1);
  }
  for (const edge of scene.edges)
    next.set("e:" + edge.id, {
      group: "edges",
      data: {
        id: "e:" + edge.id,
        key: edge.id,
        source: "n:" + edge.source,
        target: "n:" + edge.target,
        label: scene.labels || edge.alwaysLabel ? edge.label : "",
        routable: edge.source !== edge.target && bundles.get(edgePair(edge)) === 1 ? 1 : 0,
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
  const doc = container.ownerDocument;
  const context = macro ? null : doc.createElement("canvas").getContext("2d");
  const fitLabel = context
    ? (node: RenderNode, layout: GraphScene["layout"], card = false) =>
        fitNodeLabel(
          node,
          layout,
          (value, size, weight) => {
            const font = weight + " " + size + "px sans-serif";
            if (context.font !== font) context.font = font;
            return context.measureText(value).width;
          },
          card,
        )
    : undefined;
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
      {
        selector: "edge.curved",
        style: { "curve-style": "unbundled-bezier", "control-point-distances": [25], "control-point-weights": [0.5] },
      },
      {
        selector: "edge.curved.column-link",
        style: {
          "edge-distances": "node-position",
          "control-point-weights": "data(weights)",
          "control-point-distances": "data(offsets)",
        },
      },
      { selector: "edge.orthogonal", style: { "curve-style": "taxi" } },
      ...componentShapeStyles,
      {
        selector: "node[architecture = 1]",
        style: {
          "background-color": "data(paper)",
          "border-color": "data(ink)",
          "border-width": 1.5,
          color: "data(ink)",
          "font-size": 13,
          "font-weight": 600,
        },
      },
      { selector: 'node[architecture = 1][kind = "actor"]', style: { "border-width": 0, color: "#172c28" } },
      {
        selector:
          'node[architecture = 1][kind = "front"], node[architecture = 1][kind = "service"], node[architecture = 1][kind = "generic"]',
        style: { width: 136, height: 42, "text-max-width": "122px" },
      },
      ...(fitLabel
        ? [
            {
              selector: "node",
              style: {
                "font-family": "sans-serif",
                "font-size": "data(labelSize)",
                "text-wrap": "wrap",
                // Only line breaks prepared above are wanted; never wrap a third line.
                "text-max-width": "1000px",
              },
            } as const,
          ]
        : []),
      {
        selector: "node[aggregate = 1]",
        style: {
          "background-color": "#ecf2e9",
          "border-color": "#799486",
          "border-width": 1.4,
          color: "#203a34",
          "font-weight": 600,
          "font-size": 13,
          "text-max-width": "142px",
          "text-wrap": "wrap",
        },
      },
      {
        selector: "node[darkText = 1]",
        style: { width: 168, height: 56 },
      },
      { selector: 'edge[line = "dashed"]', style: { "line-style": "dashed" } },
      { selector: "edge.architecture-overview", style: { opacity: 0.38, "text-opacity": 0 } },
      cardStyle,
      { selector: ".dimmed", style: { opacity: 0.4 } },
      {
        selector: "edge.illuminated",
        style: { "underlay-color": "data(color)", "underlay-opacity": 0.24, "underlay-padding": 4 },
      },
      {
        selector: "edge.illuminated[width < 3]",
        style: { width: 2.7, "z-index": 10 },
      },
      {
        selector: "edge.followed-flow",
        style: { "underlay-opacity": 0.42, "underlay-padding": 6, "z-index": 14 },
      },
      {
        selector: "node.focal",
        style: {
          "underlay-color": "#00ad85",
          "underlay-opacity": 0.32,
          "underlay-padding": 6,
          "border-color": "#00745e",
          "border-width": 2,
        },
      },
      { selector: ":selected", style: { "overlay-color": "#24476c", "overlay-opacity": 0.2, "overlay-padding": 5 } },
      {
        selector: "node.focal[card = 1]",
        style: { "background-color": "#ddf8ef", "overlay-opacity": 0, "border-width": 2.5, "z-index": 20 },
      },
    ],
  });
  const tooltip = doc.createElement("div");
  tooltip.className = "graph-node-label";
  tooltip.hidden = true;
  tooltip.setAttribute("role", "tooltip");
  let hideTimer: ReturnType<typeof setTimeout> | undefined;
  function cancelHide() {
    clearTimeout(hideTimer);
  }
  function hideLabel() {
    cancelHide();
    tooltip.hidden = true;
    tooltip.textContent = "";
    doc.removeEventListener("keydown", dismissLabel);
  }
  function dismissLabel(event: KeyboardEvent) {
    if (event.key === "Escape") hideLabel();
  }
  function deferHide() {
    cancelHide();
    hideTimer = setTimeout(hideLabel, 220);
  }
  if (fitLabel) {
    container.append(tooltip);
    tooltip.addEventListener("pointerenter", cancelHide);
    tooltip.addEventListener("pointerleave", deferHide);
    core.on("mouseover", "node", (event) => {
      const node = event.target;
      hideLabel();
      if (!node.data("labelClipped")) return;
      tooltip.textContent = node.data("fullLabel");
      tooltip.hidden = false;
      const bounds = node.renderedBoundingBox({ includeLabels: false, includeOverlays: false });
      const limit = container.clientWidth - tooltip.offsetWidth - 8;
      const left = (bounds.x1 + bounds.x2 - tooltip.offsetWidth) / 2;
      const above = bounds.y1 - tooltip.offsetHeight - 4;
      tooltip.style.left = Math.max(8, Math.min(limit, left)) + "px";
      const topLimit = container.clientHeight - tooltip.offsetHeight - 4;
      tooltip.style.top = Math.max(4, Math.min(topLimit, above >= 4 ? above : bounds.y2 + 4)) + "px";
      doc.addEventListener("keydown", dismissLabel);
    });
    core.on("mouseout", "node", deferHide);
    core.on("viewport tap", hideLabel);
  }
  const laneOverlay = container.ownerDocument.createElement("div");
  laneOverlay.className = "architecture-lanes";
  laneOverlay.setAttribute("aria-hidden", "true");
  laneOverlay.hidden = true;
  if (!macro) {
    // Prepend so full-width lane lines run behind Cytoscape's hit-test canvases.
    container.prepend(laneOverlay);
  }
  const zoneOverlay = doc.createElement("div");
  zoneOverlay.className = "architecture-lanes";
  zoneOverlay.setAttribute("aria-hidden", "true");
  zoneOverlay.hidden = true;
  if (!macro) container.prepend(zoneOverlay);
  let lanes: ReturnType<typeof architectureLayout>["lanes"] = [];
  let zones: ArchitectureZone[] = [];
  let extendedGrid = false;
  let horizontal = false;
  function drawLanes() {
    if (laneOverlay.hidden) return;
    const { x, y } = core.pan();
    const zoom = core.zoom();
    const laneRight = extendedGrid
      ? zones.at(-1)?.right
      : (zones.find(({ key }) => key === "batch")?.left ?? zones.find(({ key }) => key === "internal")?.right);
    for (const [index, row] of Array.from(laneOverlay.children).entries()) {
      if (!(row instanceof HTMLElement)) continue;
      const lane = lanes[index];
      if (!lane) continue;
      if (horizontal) {
        row.style.left = x + lane.top * zoom + "px";
        row.style.width = (lane.bottom - lane.top) * zoom + "px";
        continue;
      }
      row.style.top = y + lane.top * zoom + "px";
      row.style.height = (lane.bottom - lane.top) * zoom + "px";
      row.style.width = laneRight === undefined ? "" : Math.max(0, x + laneRight * zoom) + "px";
    }
    for (const [index, cell] of Array.from(zoneOverlay.children).entries()) {
      if (!(cell instanceof HTMLElement)) continue;
      const zone = zones[index];
      if (!zone) continue;
      cell.style.left = x + zone.left * zoom + "px";
      cell.style.top = y + zone.top * zoom + "px";
      cell.style.width = (zone.right - zone.left) * zoom + "px";
      cell.style.height = (zone.bottom - zone.top) * zoom + "px";
    }
  }
  core.on("viewport", drawLanes);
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
  let activateNode: (id: string) => boolean = () => false;
  core.on("dbltap", "node", (event) => {
    const node = event.target;
    if (activateNode(String(node.data("key")))) return;
    core.zoom({ level: Math.max(core.zoom(), 1), position: node.position() });
    core.center(node);
  });
  let lastLayout = "";
  let lastCards = false;
  let lastArchitecture = "";
  let zoned = false;
  const fitArchitecture = () => {
    const bounds = core.elements().boundingBox();
    if (!core.nodes().length || !core.width() || !core.height()) return;
    const gutter = !horizontal && core.width() > 700 ? 135 : 0;
    const availableWidth = core.width() - gutter;
    const mapBounds = overview.getBoundingClientRect();
    const visibleHeight =
      mapBounds.height > 0
        ? Math.min(core.height(), mapBounds.top - container.getBoundingClientRect().top)
        : core.height();
    const availableHeight = visibleHeight > 72 ? visibleHeight : core.height();
    const padding = horizontal ? 20 : 28;
    const toolbar = container.closest(".map-panel")?.querySelector(".map-tools");
    const toolbarBottom = toolbar
      ? Math.max(0, toolbar.getBoundingClientRect().bottom - container.getBoundingClientRect().top)
      : 0;
    laneOverlay.style.setProperty("--tools-bottom", toolbarBottom + "px");
    const inset = toolbarBottom + (horizontal ? 42 : 0);
    const left = Math.min(bounds.x1, ...zones.map(({ left }) => left));
    const right = Math.max(bounds.x2, ...zones.map(({ right }) => right));
    const top = Math.min(bounds.y1, ...zones.map(({ top }) => top));
    const bottom = Math.max(bounds.y2, ...zones.map(({ bottom }) => bottom));
    const zoom = Math.max(
      core.minZoom(),
      Math.min(
        horizontal ? 1.55 : core.maxZoom(),
        (availableWidth - padding * 2) / Math.max(1, right - left),
        Math.max(1, availableHeight - inset - padding * 2) / Math.max(1, bottom - top),
      ),
    );
    core.viewport({
      zoom,
      pan: {
        x: gutter + availableWidth / 2 - ((left + right) / 2) * zoom,
        y: (availableHeight + inset) / 2 - ((top + bottom) / 2) * zoom,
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
  let edgeRouting: EdgeRouting = "direct";
  return {
    captureViewport() {
      const zoom = core.zoom(),
        pan = { ...core.pan() };
      const positions = new Map(core.nodes().map((node) => [node.id(), { ...node.position() }] as const));
      return () => {
        core.batch(() =>
          core.nodes().forEach((node) => {
            const point = positions.get(node.id());
            if (point) node.position(point);
          }),
        );
        core.viewport({ zoom, pan });
        drawLanes();
        refreshOverview();
      };
    },
    setEdgeRouting(routing) {
      if (macro || routing === edgeRouting) return;
      edgeRouting = routing;
      applyEdgeRouting(core, routing);
    },
    kindIcon: (kind, card = false) => (card ? cardIcon : componentSymbol)(kind, architectureKindColor(kind)),
    update(scene) {
      core.resize();
      hideLabel();
      const added = synchronize(core, scene, fitLabel);
      if (edgeRouting !== "direct") applyEdgeRouting(core, edgeRouting);
      zoned = !macro && scene.layout === "architecture" && scene.architectureZones === true;
      const candidate = scene.columns ? columnLayout(scene.nodes, scene.edges) : undefined;
      const columns =
        scene.columns === "auto" && candidate && (candidate.lanes.length > 12 || candidate.height > 12)
          ? undefined
          : candidate;
      if (horizontal && !columns) core.edges(".column-link").removeClass("column-link");
      horizontal = !!columns;
      extendedGrid = zoned && !!scene.architectureGrid && customArchitectureGrid(scene.architectureGrid);
      laneOverlay.hidden = macro || scene.layout !== "architecture" || !scene.nodes.length;
      zoneOverlay.hidden = !zoned || !scene.nodes.length;
      if (scene.layout === "architecture") {
        const key = JSON.stringify([
          scene.cards === true,
          horizontal,
          zoned,
          zoned ? scene.architectureGrid : undefined,
          scene.nodes.map(({ id, kind, architecturePlacement }) => [id, kind, architecturePlacement]),
          zoned || horizontal ? scene.edges.map(({ source, target }) => [source, target]) : [],
        ]);
        if (core.nodes().length && (lastLayout !== scene.layout || lastArchitecture !== key)) {
          const layout = zoned ? zonedArchitectureLayout(scene.nodes, scene.edges, scene.architectureGrid) : undefined;
          const placed = columns ?? layout ?? architectureLayout(scene.nodes);
          lanes = placed.lanes;
          zones = layout?.zones ?? [];
          zoneOverlay.replaceChildren(
            ...zones.map(({ key, label }) => {
              const zone = doc.createElement("div");
              zone.className = "architecture-zone";
              zone.dataset.zone = key;
              const caption = doc.createElement("span");
              caption.textContent = label;
              zone.append(caption);
              return zone;
            }),
          );
          laneOverlay.replaceChildren(
            ...lanes.map(({ label }) => {
              const row = container.ownerDocument.createElement("div");
              row.className = horizontal ? "flow-column" : "architecture-lane";
              const caption = container.ownerDocument.createElement("span");
              caption.textContent = label;
              row.append(caption);
              return row;
            }),
          );
          core
            .layout({
              name: "preset",
              positions: Object.fromEntries(placed.positions),
              animate: false,
              fit: false,
            })
            .run();
          if (horizontal)
            core.batch(() =>
              core.edges("[routable = 1]").forEach((edge) => {
                const a = edge.source().position(),
                  b = edge.target().position();
                const dx = b.x - a.x,
                  dy = b.y - a.y;
                if (dx === 0) {
                  edge.data({ weights: [0.25, 0.75], offsets: Math.abs(dy) > 112 ? [115, 115] : [6, 6] });
                  edge.addClass("column-link");
                  return;
                }
                // Project horizontal tangents onto the line between node centres.
                const length = Math.hypot(dx, dy),
                  reach = dx * 0.47;
                const weight = (reach * dx) / (length * length),
                  distance = (reach * dy) / length;
                edge.data({ weights: [weight, 1 - weight], offsets: [-distance, distance] });
                edge.addClass("column-link");
              }),
            );
          fitArchitecture();
        }
        lastArchitecture = key;
      } else if (
        (added || lastLayout !== scene.layout || lastCards !== (scene.cards === true)) &&
        core.nodes().length
      ) {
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
      lastCards = scene.cards === true;
      drawLanes();
      refreshOverview();
    },
    onSelect(callback) {
      select = callback;
    },
    onActivateNode(callback) {
      activateNode = callback;
    },
    onZoom(callback) {
      core.on("zoom", () => callback(core.zoom()));
      callback(core.zoom());
    },
    highlight(selection, traceArchitectureCallers, showOverviewFocus, openedFlowIds) {
      core
        .edges()
        .toggleClass(
          "architecture-overview",
          zoned && showOverviewFocus === true && !selection && core.edges().length > 40,
        );
      highlightSelection(
        core,
        selection,
        traceArchitectureCallers === true && !horizontal && lastLayout === "architecture",
        openedFlowIds,
      );
    },
    resize() {
      hideLabel();
      core.resize();
      drawLanes();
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
