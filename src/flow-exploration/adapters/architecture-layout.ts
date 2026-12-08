import { architectureTier, architectureTierLabels } from "../domain/component-kind";
import type { RenderNode } from "../ports/graph-renderer";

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
