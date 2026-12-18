// A loop is one visible exchange, even though it is both incoming and outgoing.
export function incidentCounts(edges: readonly { source: string; target: string }[]) {
  const counts = new Map<string, number>();
  const add = (id: string) => counts.set(id, (counts.get(id) ?? 0) + 1);
  for (const { source, target } of edges) {
    add(source);
    if (target !== source) add(target);
  }
  return counts;
}
