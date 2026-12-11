import { stronglyConnected } from "./topology";

export type MatrixPair = { readonly source: string; readonly target: string };

export type MatrixPattern =
  | { kind: "cycle"; size: number; evidence: readonly MatrixPair[] }
  | { kind: "reciprocal"; evidence: readonly MatrixPair[] }
  | { kind: "hub"; node: string; axis: "row" | "column"; neighbors: number; evidence: readonly MatrixPair[] }
  | { kind: "blocks"; count: number; evidence: readonly MatrixPair[] }
  | { kind: "triangle"; side: "above" | "below"; pairs: number; evidence: readonly MatrixPair[] };

type Adjacency = ReadonlyMap<string, Set<string>>;

const pair = (source: string, target: string): MatrixPair => ({ source, target });

function cycleWitness(members: readonly string[], outgoing: Adjacency): MatrixPair[] {
  const root = members[0]!;
  const inside = new Set(members);
  const parent = new Map<string, string>([[root, root]]);
  const queue = [root];
  for (const current of queue) {
    for (const next of outgoing.get(current) ?? []) {
      if (!inside.has(next)) continue;
      if (next === root && current !== root) {
        const path = [pair(current, root)];
        for (let cursor = current; cursor !== root;) {
          const previous = parent.get(cursor)!;
          path.push(pair(previous, cursor));
          cursor = previous;
        }
        return path.reverse();
      }
      if (!parent.has(next)) {
        parent.set(next, current);
        queue.push(next);
      }
    }
  }
  return [];
}

function isolatedBlocks(ids: readonly string[], outgoing: Adjacency, incoming: Adjacency) {
  const visited = new Set<string>();
  const evidence: MatrixPair[] = [];
  let count = 0;
  for (const root of ids) {
    if (visited.has(root)) continue;
    const queue = [root];
    visited.add(root);
    for (const node of queue) {
      for (const neighbors of [outgoing.get(node)!, incoming.get(node)!]) {
        for (const neighbor of neighbors) {
          if (!visited.has(neighbor)) {
            visited.add(neighbor);
            queue.push(neighbor);
          }
        }
      }
    }
    if (queue.length < 2) continue;
    count++;
    if (evidence.length < 3) {
      const firstOut = outgoing.get(root)!.values().next().value;
      const firstIn = incoming.get(root)!.values().next().value;
      if (firstOut !== undefined) evidence.push(pair(root, firstOut));
      else if (firstIn !== undefined) evidence.push(pair(firstIn, root));
    }
  }
  return count >= 2 ? { kind: "blocks" as const, count, evidence } : null;
}

/** One edge per non-zero cell; loops and parallel flows do not inflate motifs. */
export function matrixPatterns(
  axis: readonly string[],
  rows: ReadonlyMap<string, ReadonlyMap<string, readonly unknown[]>>,
  aggregate: boolean,
): readonly MatrixPattern[] {
  const position = new Map(axis.map((id, index) => [id, index]));
  // Stable scan for structural motifs; only the triangle depends on the selected axis order.
  const ids = [...position.keys()].sort();
  const outgoing = new Map(ids.map((id) => [id, new Set<string>()]));
  const incoming = new Map(ids.map((id) => [id, new Set<string>()]));
  let above = 0;
  let below = 0;
  const samples: MatrixPair[] = [];
  for (const from of ids) {
    const row = rows.get(from);
    if (!row) continue;
    for (const [to, flows] of row) {
      if (from === to || !position.has(to) || !flows.length) continue;
      outgoing.get(from)!.add(to);
      incoming.get(to)!.add(from);
      if (position.get(from)! < position.get(to)!) above++;
      else below++;
      if (samples.length < 3) samples.push(pair(from, to));
    }
  }
  if (!above && !below) return [];

  const patterns: MatrixPattern[] = [];
  if (aggregate) {
    for (const source of ids) {
      const target = [...outgoing.get(source)!].sort().find((id) => incoming.get(source)!.has(id));
      if (target !== undefined) {
        patterns.push({ kind: "reciprocal", evidence: [pair(source, target), pair(target, source)] });
        break;
      }
    }
  } else {
    const cycle = stronglyConnected(ids, outgoing, incoming).sort(
      (left, right) => right.length - left.length || left[0]!.localeCompare(right[0]!),
    )[0];
    if (cycle) patterns.push({ kind: "cycle", size: cycle.length, evidence: cycleWitness(cycle, outgoing) });
  }

  let hub: Extract<MatrixPattern, { kind: "hub" }> | undefined;
  const threshold = Math.max(3, Math.ceil(Math.sqrt(ids.length)));
  for (const node of ids) {
    for (const axis of ["column", "row"] as const) {
      const neighbors = (axis === "column" ? incoming : outgoing).get(node)!;
      if (neighbors.size < threshold || (hub && neighbors.size <= hub.neighbors)) continue;
      hub = {
        kind: "hub",
        node,
        axis,
        neighbors: neighbors.size,
        evidence: [...neighbors]
          .sort()
          .slice(0, 3)
          .map((id) => (axis === "column" ? pair(id, node) : pair(node, id))),
      };
    }
  }
  if (hub) patterns.push(hub);

  const blocks = isolatedBlocks(ids, outgoing, incoming);
  if (blocks) patterns.push(blocks);

  if ((above === 0 || below === 0) && above + below >= 4) {
    patterns.push({ kind: "triangle", side: above > 0 ? "above" : "below", pairs: above + below, evidence: samples });
  }
  return patterns.slice(0, 3);
}
