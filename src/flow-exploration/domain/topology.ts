import type { DependencyGraph, Flow } from "./model";

export interface TopologyGroup {
  readonly id: string;
  readonly label: string;
  readonly members: readonly string[];
}

export interface AggregateFlow {
  readonly id: string;
  readonly source: string;
  readonly target: string;
  readonly flows: readonly Flow[];
}

export interface ComponentMetric {
  readonly id: string;
  readonly incoming: number;
  readonly outgoing: number;
  readonly neighbors: number;
}

export interface Topology {
  readonly groups: readonly TopologyGroup[];
  readonly edges: readonly AggregateFlow[];
  readonly metrics: readonly ComponentMetric[];
  readonly cycles: readonly (readonly string[])[];
}

function indexes(graph: DependencyGraph) {
  const outgoing = new Map<string, Set<string>>();
  const incoming = new Map<string, Set<string>>();
  for (const node of graph.components) {
    outgoing.set(node.id, new Set());
    incoming.set(node.id, new Set());
  }
  for (const edge of graph.flows) {
    outgoing.get(edge.source)!.add(edge.target);
    incoming.get(edge.target)!.add(edge.source);
  }
  return { outgoing, incoming };
}

export function stronglyConnected(
  ids: readonly string[],
  outgoing: ReadonlyMap<string, Set<string>>,
  incoming: ReadonlyMap<string, Set<string>>,
) {
  const visited = new Set<string>();
  const finish: string[] = [];
  for (const id of ids) {
    if (visited.has(id)) continue;
    visited.add(id);
    const stack = [{ id, next: outgoing.get(id)!.values() }];
    while (stack.length) {
      const current = stack[stack.length - 1]!;
      const neighbor = current.next.next();
      if (neighbor.done) {
        finish.push(current.id);
        stack.pop();
      } else if (!visited.has(neighbor.value)) {
        visited.add(neighbor.value);
        stack.push({ id: neighbor.value, next: outgoing.get(neighbor.value)!.values() });
      }
    }
  }
  visited.clear();
  const cycles: string[][] = [];
  for (const id of finish.reverse()) {
    if (visited.has(id)) continue;
    const members = [id];
    visited.add(id);
    for (let i = 0; i < members.length; i++) {
      for (const neighbor of incoming.get(members[i]!)!) {
        if (!visited.has(neighbor)) {
          visited.add(neighbor);
          members.push(neighbor);
        }
      }
    }
    if (members.length > 1 || outgoing.get(id)!.has(id)) cycles.push(members.sort());
  }
  return cycles;
}

export function analyzeTopology(graph: DependencyGraph, groupSize = 24): Topology {
  if (!Number.isInteger(groupSize) || groupSize < 1) throw new RangeError("Invalid group size.");
  const { outgoing, incoming } = indexes(graph);
  const names = new Map(graph.components.map((node) => [node.id, node.name || node.technicalName]));
  const ids = [...names.keys()].sort();
  const neighbors = new Map(ids.map((id) => [id, [...new Set([...outgoing.get(id)!, ...incoming.get(id)!])].sort()]));
  const seeds = [...ids].sort((a, b) => neighbors.get(b)!.length - neighbors.get(a)!.length || (a < b ? -1 : 1));
  const membership = new Map<string, string>();
  const groups: TopologyGroup[] = [];
  for (const seed of seeds) {
    if (membership.has(seed)) continue;
    const id = "group:" + seed;
    const members = [seed];
    membership.set(seed, id);
    for (let i = 0; i < members.length && members.length < groupSize; i++) {
      for (const next of neighbors.get(members[i]!)!) {
        if (membership.has(next)) continue;
        membership.set(next, id);
        members.push(next);
        if (members.length === groupSize) break;
      }
    }
    groups.push({ id, label: names.get(seed)!, members });
  }

  const counts = new Map(ids.map((id) => [id, { incoming: 0, outgoing: 0 }]));
  const aggregates = new Map<string, { id: string; source: string; target: string; flows: Flow[] }>();
  for (const flow of graph.flows) {
    counts.get(flow.source)!.outgoing++;
    counts.get(flow.target)!.incoming++;
    const source = membership.get(flow.source)!;
    const target = membership.get(flow.target)!;
    const id = "aggregate:" + JSON.stringify([source, target]);
    let edge = aggregates.get(id);
    if (!edge) {
      edge = { id, source, target, flows: [] };
      aggregates.set(id, edge);
    }
    edge.flows.push(flow);
  }
  return {
    groups,
    edges: [...aggregates.values()],
    metrics: ids.map((id) => ({ id, ...counts.get(id)!, neighbors: neighbors.get(id)!.length })),
    cycles: stronglyConnected(ids, outgoing, incoming),
  };
}

export function groupGraph(graph: DependencyGraph, group: TopologyGroup): DependencyGraph {
  const members = new Set(group.members);
  return {
    components: graph.components.filter((node) => members.has(node.id)),
    flows: graph.flows.filter((flow) => members.has(flow.source) && members.has(flow.target)),
  };
}

export function dependencyMatrix(flows: readonly { source: string; target: string; count: number }[]) {
  const rows = new Map<string, Map<string, number>>();
  for (const flow of flows) {
    let row = rows.get(flow.source);
    if (!row) {
      row = new Map();
      rows.set(flow.source, row);
    }
    row.set(flow.target, (row.get(flow.target) ?? 0) + flow.count);
  }
  return rows;
}
