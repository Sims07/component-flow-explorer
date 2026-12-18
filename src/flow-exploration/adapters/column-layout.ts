import { stronglyConnected } from "../domain/topology";
import type { RenderNode, RenderEdge } from "../ports/graph-renderer";

// Keep a cycle in one column, then rank the condensed DAG by longest path.
export function columnLayout(nodes: readonly RenderNode[], edges: readonly RenderEdge[]) {
  const ids = nodes.map((n) => n.id);
  const adjacency = () => new Map(ids.map((id) => [id, new Set<string>()]));
  const incoming = adjacency(),
    outgoing = adjacency();
  for (const { source, target } of edges) {
    incoming.get(target)!.add(source);
    outgoing.get(source)!.add(target);
  }
  const group = new Map(ids.map((id) => [id, id]));
  for (const cycle of stronglyConnected(ids, outgoing, incoming)) for (const id of cycle) group.set(id, cycle[0]!);
  const next = adjacency(),
    pending = new Map<string, number>(),
    depth = new Map<string, number>();
  for (const { source, target } of edges) {
    const from = group.get(source)!,
      to = group.get(target)!;
    if (from === to || next.get(from)!.has(to)) continue;
    next.get(from)!.add(to);
    pending.set(to, (pending.get(to) ?? 0) + 1);
  }
  const queue = [...new Set(group.values())].filter((id) => !pending.has(id));
  for (const id of queue) {
    for (const to of next.get(id)!) {
      depth.set(to, Math.max(depth.get(to) ?? 0, (depth.get(id) ?? 0) + 1));
      const remaining = pending.get(to)! - 1;
      pending.set(to, remaining);
      if (!remaining) queue.push(to);
    }
  }
  const columns: string[][] = [];
  for (const id of ids) (columns[depth.get(group.get(id)!) ?? 0] ??= []).push(id);
  // Stable barycentric sweeps favour alignment with immediate neighbours.
  const ranks = new Map<string, number>();
  const index = (column: string[]) => column.forEach((id, i) => ranks.set(id, (i + 0.5) / column.length));
  columns.forEach(index);
  function sweep(order: string[][], links: Map<string, Set<string>>) {
    for (const column of order) {
      const scores = new Map<string, number>();
      for (const id of column) {
        let sum = 0,
          count = 0;
        for (const other of links.get(id)!)
          if (group.get(id) !== group.get(other)) {
            sum += ranks.get(other)!;
            count++;
          }
        scores.set(id, count ? sum / count : ranks.get(id)!);
      }
      column.sort((a, b) => scores.get(a)! - scores.get(b)!);
      index(column);
    }
  }
  for (let pass = 0; pass < 3; pass++) {
    sweep(columns, incoming);
    sweep([...columns].reverse(), outgoing);
  }
  const positions = new Map<string, { x: number; y: number }>();
  const lanes = columns.map((column, i) => {
    const x = i * 218;
    column.forEach((id, j) => positions.set("n:" + id, { x, y: (j - (column.length - 1) / 2) * 112 }));
    const title =
      columns.length === 1
        ? "Composants"
        : i === 0
          ? "Sources"
          : i === columns.length - 1
            ? "Destinations"
            : "Niveau " + (i + 1);
    return { top: x - 91, bottom: x + 91, label: title + " · " + column.length };
  });
  return { positions, lanes, height: columns.reduce((max, c) => Math.max(max, c.length), 0) };
}
