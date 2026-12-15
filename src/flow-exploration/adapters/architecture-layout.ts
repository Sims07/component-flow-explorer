import {
  customArchitectureGrid,
  defaultArchitectureGrid,
  defaultArchitecturePlacement,
  type ArchitectureColumn,
  type ArchitectureGrid,
} from "../domain/architecture-rules";
import {
  architectureTier,
  architectureTierLabels,
  internalArchitectureTier,
  internalArchitectureLabels,
} from "../domain/component-kind";
import type { RenderEdge, RenderNode } from "../ports/graph-renderer";

export function architectureLayout(nodes: readonly RenderNode[]) {
  const bands: RenderNode[][] = architectureTierLabels.map(() => []);
  for (const node of nodes) bands[architectureTier(node.kind ?? "generic")]!.push(node);
  const columns = Math.max(1, Math.ceil(Math.sqrt(nodes.length * 1.5)));
  const positions = new Map<string, { x: number; y: number }>();
  const labels = new Intl.Collator("fr", { numeric: true });
  const rowSpacing = nodes.length <= 40 ? 92 : 104;
  const laneGap = nodes.length <= 40 ? 30 : 56;
  const laneInset = (rowSpacing + laneGap) / 2;
  let top = 0;
  const lanes: { label: string; top: number; bottom: number }[] = [];
  for (const [index, band] of bands.entries()) {
    if (!band.length) continue;
    band.sort((a, b) => labels.compare(a.label, b.label) || a.id.localeCompare(b.id));
    for (const [index, node] of band.entries()) {
      const row = Math.floor(index / columns);
      const rowSize = Math.min(columns, band.length - row * columns);
      positions.set("n:" + node.id, {
        x: ((index % columns) - (rowSize - 1) / 2) * 170,
        y: top + row * rowSpacing,
      });
    }
    const next = top + Math.ceil(band.length / columns) * rowSpacing + laneGap;
    lanes.push({ label: architectureTierLabels[index]!, top: top - laneInset, bottom: next - laneInset });
    top = next;
  }
  return { positions, lanes };
}

export function architecturePositions(nodes: readonly RenderNode[]): Map<string, { x: number; y: number }> {
  return architectureLayout(nodes).positions;
}

export type ArchitectureZone = {
  key: ArchitectureColumn;
  label: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
};

type Position = { x: number; y: number };

const columnSpacing = 170;
const sideMinimumWidth = 250;

export function zonedArchitectureLayout(
  nodes: readonly RenderNode[],
  edges: readonly RenderEdge[],
  grid = defaultArchitectureGrid,
) {
  if (customArchitectureGrid(grid) || nodes.some((node) => node.architecturePlacement))
    return customizedArchitectureLayout(nodes, grid);
  const internal = internalArchitectureLabels.map((): RenderNode[] => []);
  const batches: RenderNode[] = [];
  const boundary: RenderNode[] = [];
  const external: RenderNode[] = [];
  for (const node of nodes) {
    const tier = internalArchitectureTier(node.kind ?? "generic");
    if (tier !== undefined) internal[tier]!.push(node);
    else if (node.kind === "batch") batches.push(node);
    else if (node.kind === "esb") boundary.push(node);
    else external.push(node);
  }
  const names = new Intl.Collator("fr", { numeric: true });
  const compare = (a: RenderNode, b: RenderNode) => names.compare(a.label, b.label) || a.id.localeCompare(b.id);
  const count = internal.reduce((sum, band) => sum + band.length, 0);
  const columns = Math.max(1, Math.ceil(Math.sqrt(count * 1.5)));
  const rowSpacing = nodes.length <= 40 ? 92 : 104;
  const laneGap = nodes.length <= 40 ? 30 : 56;
  const inset = (rowSpacing + laneGap) / 2;
  const positions = new Map<string, Position>();
  const lanes: { label: string; top: number; bottom: number }[] = [];
  const topicLinks = new Map<string, Set<string>>();
  const kinds = new Map(nodes.map((node) => [node.id, node.kind]));
  for (const { source, target } of edges) {
    const [eip, topic] = kinds.get(source) === "eip" ? [source, target] : [target, source];
    if (kinds.get(eip) !== "eip" || kinds.get(topic) !== "topic") continue;
    const linked = topicLinks.get(eip) ?? new Set<string>();
    linked.add(topic);
    topicLinks.set(eip, linked);
  }

  let nextTop = 0;
  let populatedWidth = 0;
  const location = new Map<number, number>();
  for (const [tier, band] of internal.entries()) {
    if (!band.length) continue;
    band.sort(compare);
    location.set(tier, nextTop);
    const occupiedColumns = Math.min(columns, band.length);
    populatedWidth = Math.max(populatedWidth, occupiedColumns * columnSpacing);
    const next = nextTop + Math.ceil(band.length / columns) * rowSpacing + laneGap;
    lanes.push({ label: internalArchitectureLabels[tier]!, top: nextTop - inset, bottom: next - inset });
    if (tier !== internalArchitectureTier("eip")) {
      for (const [i, node] of band.entries()) {
        const size = Math.min(columns, band.length - Math.floor(i / columns) * columns);
        positions.set("n:" + node.id, {
          x: ((i % columns) - (size - 1) / 2) * columnSpacing,
          y: nextTop + Math.floor(i / columns) * rowSpacing,
        });
      }
    }
    nextTop = next;
  }

  const eipTier = internalArchitectureTier("eip")!;
  const preferred = internal[eipTier]!.map((node) => {
    const linked = [...(topicLinks.get(node.id) ?? [])].flatMap((id) => {
      const position = positions.get("n:" + id);
      return position ? [position.x] : [];
    });
    return { node, x: linked.length ? linked.reduce((sum, x) => sum + x, 0) / linked.length : 0 };
  });
  // Fill the nearest free slot for each EIP, one row at a time; repeated contracts
  // do not pull it toward a topic. Sorting keeps the layout independent of import order.
  preferred.sort((a, b) => a.x - b.x || compare(a.node, b.node));
  const slots = Math.max(1, Math.round(populatedWidth / columnSpacing));
  for (let first = 0; first < preferred.length; first += columns) {
    const used = new Set<number>();
    for (const { node, x } of preferred.slice(first, first + columns)) {
      let best = -1;
      let distance = Infinity;
      for (let index = 0; index < slots; index++) {
        const offset = (index - (slots - 1) / 2) * columnSpacing;
        if (!used.has(index) && Math.abs(offset - x) < distance) {
          distance = Math.abs(offset - x);
          best = index;
        }
      }
      used.add(best);
      positions.set("n:" + node.id, {
        x: (best - (slots - 1) / 2) * columnSpacing,
        y: location.get(eipTier)! + Math.floor(first / columns) * rowSpacing,
      });
    }
  }

  const zones: ArchitectureZone[] = [];
  const top = -inset - 42;
  const internalCoreRight = populatedWidth / 2 + 24;
  const internalLeft = count ? -internalCoreRight : -sideMinimumWidth / 2;
  let right = internalCoreRight;
  let bottom = Math.max(inset, nextTop - inset);
  const sideStart = location.get(architectureTier("service")) ?? 0;
  const sideRows = Math.max(3, Math.floor((bottom - sideStart) / rowSpacing) + 1);
  let batchZone: ArchitectureZone | undefined;
  if (batches.length) {
    const left = count ? right : internalLeft;
    right = left + sideMinimumWidth + (Math.ceil(batches.length / sideRows) - 1) * columnSpacing;
    batches.sort(compare).forEach((node, index) => {
      const y = sideStart + (index % sideRows) * rowSpacing;
      positions.set("n:" + node.id, {
        x: left + sideMinimumWidth / 2 + Math.floor(index / sideRows) * columnSpacing,
        y,
      });
      bottom = Math.max(bottom, y + inset);
    });
    batchZone = { key: "batch", label: "Batchs", left, right, top: top + (count ? 0 : 24), bottom };
  }
  if (count || batches.length)
    zones.push({ key: "internal", label: "SI interne", left: internalLeft, right, top, bottom });
  if (batchZone) zones.push(batchZone);
  for (const [key, label, band] of [
    ["boundary", "Frontière", boundary],
    ["external", "Hors SI", external],
  ] as const) {
    if (!band.length) continue;
    const left = zones.length ? right : -sideMinimumWidth / 2;
    const width = Math.max(
      sideMinimumWidth,
      sideMinimumWidth + (Math.ceil(band.length / sideRows) - 1) * columnSpacing,
    );
    right = left + width;
    band.sort(compare).forEach((node, index) => {
      // Stagger the columns: a direct crossing should not look like a connection through an ESB.
      const offset = key === "boundary" ? 0.55 : -0.5;
      const y = sideStart + ((index % sideRows) + offset) * rowSpacing;
      positions.set("n:" + node.id, {
        x: left + sideMinimumWidth / 2 + Math.floor(index / sideRows) * columnSpacing,
        y,
      });
      bottom = Math.max(bottom, y + inset);
    });
    zones.push({ key, label, left, right, top, bottom });
  }
  return { positions, lanes, zones: zones.map((zone) => ({ ...zone, bottom })) };
}

/** In a customized view the rows line up across columns, including for built-in placements. */
function customizedArchitectureLayout(nodes: readonly RenderNode[], grid: ArchitectureGrid) {
  const columns = grid.columns.map(({ id: key, label }) => ({
    key,
    label,
    bands: new Map(grid.rows.map(({ id }) => [id, [] as RenderNode[]])),
    slots: 1,
    left: 0,
    right: 0,
  }));
  const byColumn = new Map(columns.map((column) => [column.key, column]));
  for (const node of nodes) {
    const placement = node.architecturePlacement ?? defaultArchitecturePlacement(node.kind);
    byColumn.get(placement.column)?.bands.get(placement.row)?.push(node);
  }
  const activeColumns = columns.filter(
    ({ key, bands }) => key.startsWith("custom-") || [...bands.values()].some((band) => band.length),
  );
  let right = 0;
  for (const column of activeColumns) {
    const largest = Math.max(1, ...[...column.bands.values()].map((band) => band.length));
    column.slots = column.key === "internal" ? Math.ceil(Math.sqrt(largest * 1.5)) : Math.ceil(Math.sqrt(largest / 3));
    column.left = right;
    column.right = right += Math.max(sideMinimumWidth, column.slots * columnSpacing + 40);
  }
  const collator = new Intl.Collator("fr", { numeric: true });
  const positions = new Map<string, Position>();
  const lanes: { label: string; top: number; bottom: number }[] = [];
  let top = 0;
  const rowSpacing = 104;
  for (const { id, label } of grid.rows) {
    let tracks = id >= defaultArchitectureGrid.rows.length ? 1 : 0;
    for (const { bands, left, right, slots } of activeColumns) {
      const band = bands.get(id) ?? [];
      tracks = Math.max(tracks, Math.ceil(band.length / slots));
      band.sort((a, b) => collator.compare(a.label, b.label) || a.id.localeCompare(b.id));
      for (const [index, node] of band.entries()) {
        const track = Math.floor(index / slots);
        const size = Math.min(slots, band.length - track * slots);
        positions.set("n:" + node.id, {
          x: (left + right) / 2 + ((index % slots) - (size - 1) / 2) * columnSpacing,
          y: top + (track + 0.5) * rowSpacing,
        });
      }
    }
    if (!tracks) continue;
    const bottom = top + tracks * rowSpacing;
    lanes.push({ label, top, bottom });
    top = bottom;
  }
  const zones: ArchitectureZone[] = activeColumns.map(({ key, label, left, right }) => ({
    key,
    label,
    left,
    right,
    top: -42,
    bottom: top,
  }));
  return { positions, lanes, zones };
}
