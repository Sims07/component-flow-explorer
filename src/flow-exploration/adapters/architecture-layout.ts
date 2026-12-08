import type { ComponentKind } from "../domain/component-kind";
import type { RenderNode } from "../ports/graph-renderer";

const tier: Record<ComponentKind, number> = {
  front: 0,
  bff: 1,
  service: 2,
  batch: 2,
  eip: 2,
  generic: 2,
  topic: 3,
  database: 3,
};

export function architecturePositions(nodes: readonly RenderNode[]): Map<string, { x: number; y: number }> {
  const bands: RenderNode[][] = [[], [], [], []];
  for (const node of nodes) bands[tier[node.kind ?? "generic"]]!.push(node);
  const columns = Math.max(1, Math.ceil(Math.sqrt(nodes.length * 1.5)));
  const positions = new Map<string, { x: number; y: number }>();
  const labels = new Intl.Collator("fr", { numeric: true });
  let top = 0;
  for (const band of bands) {
    if (!band.length) continue;
    band.sort((a, b) => labels.compare(a.label, b.label) || a.id.localeCompare(b.id));
    for (const [index, node] of band.entries()) {
      const row = Math.floor(index / columns);
      const rowSize = Math.min(columns, band.length - row * columns);
      positions.set("n:" + node.id, {
        x: ((index % columns) - (rowSize - 1) / 2) * 170,
        y: top + row * 104,
      });
    }
    top += Math.ceil(band.length / columns) * 104 + 56;
  }
  return positions;
}
