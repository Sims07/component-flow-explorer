import type { ComponentKind } from "../domain/component-kind";
import type { RenderNode } from "../ports/graph-renderer";

const tier: Record<ComponentKind, number> = {
  actor: 0,
  "external-actor": 0,
  front: 1,
  bff: 2,
  "am-gateway": 3,
  service: 4,
  batch: 4,
  eip: 4,
  generic: 4,
  topic: 5,
  database: 5,
};

export function architecturePositions(nodes: readonly RenderNode[]): Map<string, { x: number; y: number }> {
  const bands: RenderNode[][] = [[], [], [], [], [], []];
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
