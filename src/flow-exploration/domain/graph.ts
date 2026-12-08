import { componentId, exchangeKind } from "./model";
import type { Component, DependencyGraph, Endpoint, Flow, FlowInput } from "./model";

export type Direction = "incoming" | "outgoing" | "both";

export function buildGraph(inputs: readonly FlowInput[]): DependencyGraph {
  const components = new Map<string, Component>();
  const flows: Flow[] = [];
  const ids = new Set<string>();

  function register(endpoint: Endpoint): string {
    const id = componentId(endpoint);
    if (!components.has(id)) {
      components.set(id, { id, name: endpoint.name.trim(), technicalName: endpoint.technicalName.trim() });
    }
    return id;
  }

  for (const input of inputs) {
    if (!input.id.trim() || ids.has(input.id)) throw new Error("Invalid or duplicate flow identity.");
    ids.add(input.id);
    flows.push({
      id: input.id,
      name: input.name,
      source: register(input.caller),
      target: register(input.callee),
      exchange: exchangeKind(input.exchange),
    });
  }

  return { components: [...components.values()], flows };
}

export function neighborhood(
  graph: DependencyGraph,
  root: string,
  depth: number,
  direction: Direction,
): DependencyGraph {
  if (!Number.isInteger(depth) || depth < 0) throw new RangeError("Invalid depth.");
  return traverse(graph, root, direction, depth);
}

/** Whole connected chain in the selected direction, with one adjacency build and a cycle-safe traversal. */
export function reachableNeighborhood(graph: DependencyGraph, root: string, direction: Direction): DependencyGraph {
  return traverse(graph, root, direction, Number.POSITIVE_INFINITY);
}

function traverse(graph: DependencyGraph, root: string, direction: Direction, depth: number): DependencyGraph {
  if (!graph.components.some((component) => component.id === root)) throw new Error("Unknown component.");
  const adjacent = new Map<string, Set<string>>();
  const add = (from: string, to: string) => {
    let neighbors = adjacent.get(from);
    if (!neighbors) {
      neighbors = new Set<string>();
      adjacent.set(from, neighbors);
    }
    neighbors.add(to);
  };
  if (depth > 0) {
    for (const flow of graph.flows) {
      if (direction !== "incoming") add(flow.source, flow.target);
      if (direction !== "outgoing") add(flow.target, flow.source);
    }
  }
  const seen = new Set([root]);
  const queue = [{ id: root, distance: 0 }];
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const { id, distance } = queue[cursor]!;
    if (distance >= depth) break;
    for (const neighbor of adjacent.get(id) ?? []) {
      if (seen.has(neighbor)) continue;
      seen.add(neighbor);
      queue.push({ id: neighbor, distance: distance + 1 });
    }
  }

  return {
    components: graph.components.filter((component) => seen.has(component.id)),
    flows: graph.flows.filter((flow) => seen.has(flow.source) && seen.has(flow.target)),
  };
}
