import type { DependencyGraph, ExchangeKind, Flow } from "./model";
import type { Topology } from "./topology";

export type MatrixMeasure = "all" | ExchangeKind;
export type MatrixOrder = "topology" | "name" | "volume";

export function matrixData(
  graph: DependencyGraph,
  topology: Topology,
  grouped: boolean,
  measure: MatrixMeasure,
  order: MatrixOrder,
) {
  const names = new Map(graph.components.map((node) => [node.id, node.name || node.technicalName]));
  const nodes = grouped
    ? topology.groups.map((group) => ({ id: group.id, label: group.label + " (" + group.members.length + ")" }))
    : topology.groups.flatMap((group) => group.members.map((id) => ({ id, label: names.get(id) ?? id })));
  const rows = new Map<string, Map<string, Flow[]>>();
  const incoming = new Map<string, number>();
  const outgoing = new Map<string, number>();
  let total = 0;
  const add = (source: string, target: string, flow: Flow) => {
    if (measure !== "all" && flow.exchange !== measure) return;
    let row = rows.get(source);
    if (!row) {
      row = new Map();
      rows.set(source, row);
    }
    let cell = row.get(target);
    if (!cell) {
      cell = [];
      row.set(target, cell);
    }
    cell.push(flow);
    incoming.set(target, (incoming.get(target) ?? 0) + 1);
    outgoing.set(source, (outgoing.get(source) ?? 0) + 1);
    total++;
  };
  if (grouped) {
    for (const edge of topology.edges) {
      for (const flow of edge.flows) add(edge.source, edge.target, flow);
    }
  } else {
    for (const flow of graph.flows) add(flow.source, flow.target, flow);
  }
  const volume = (id: string) => (incoming.get(id) ?? 0) + (outgoing.get(id) ?? 0);
  const collator = new Intl.Collator("fr", { numeric: true, sensitivity: "base" });
  const byName = (a: (typeof nodes)[number], b: (typeof nodes)[number]) =>
    collator.compare(a.label, b.label) || a.id.localeCompare(b.id);
  if (order === "name") nodes.sort(byName);
  if (order === "volume") nodes.sort((a, b) => volume(b.id) - volume(a.id) || byName(a, b));
  const cycleOf = new Map<string, number>();
  if (!grouped) {
    topology.cycles.forEach((members, index) => {
      for (const id of members) cycleOf.set(id, index);
    });
  }
  return { nodes, rows, incoming, outgoing, total, cycleOf };
}
