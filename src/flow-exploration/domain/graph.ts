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
  if (!graph.components.some((component) => component.id === root)) throw new Error("Unknown component.");

  const seen = new Set([root]);
  let frontier = [root];
  for (let level = 0; level < depth && frontier.length; level++) {
    const next = new Set<string>();
    const current = new Set(frontier);
    for (const flow of graph.flows) {
      if (direction !== "incoming" && current.has(flow.source) && !seen.has(flow.target)) next.add(flow.target);
      if (direction !== "outgoing" && current.has(flow.target) && !seen.has(flow.source)) next.add(flow.source);
    }
    frontier = [...next];
    for (const id of frontier) seen.add(id);
  }

  return {
    components: graph.components.filter((component) => seen.has(component.id)),
    flows: graph.flows.filter((flow) => seen.has(flow.source) && seen.has(flow.target)),
  };
}
