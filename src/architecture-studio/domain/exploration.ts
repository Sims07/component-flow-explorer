import { taggedComponentState } from "./component-state";
import type { StudioFlow } from "./studio";

/** A directed shortest path, preserving the actual imported exchanges. */
export function shortestStudioPath(flows: readonly StudioFlow[], from: string, to: string): StudioFlow[] {
  const adjacency = new Map<string, StudioFlow[]>();
  for (const flow of flows) {
    const next = adjacency.get(flow.source) ?? [];
    next.push(flow);
    adjacency.set(flow.source, next);
  }
  const parents = new Map<string, StudioFlow>();
  const visited = new Set([from]);
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i]!;
    if (id === to) {
      const result: StudioFlow[] = [];
      let current = to;
      while (current !== from) {
        const flow = parents.get(current)!;
        result.unshift(flow);
        current = flow.source;
      }
      return result;
    }
    for (const flow of adjacency.get(id) ?? []) {
      if (visited.has(flow.target)) continue;
      visited.add(flow.target);
      parents.set(flow.target, flow);
      queue.push(flow.target);
    }
  }
  return [];
}

export function neighboringFlows(flows: readonly StudioFlow[], id: string, direction: "in" | "out") {
  return flows.filter((flow) => (direction === "in" ? flow.target : flow.source) === id);
}

export const flowStates = ["existing", "future", "retiring", "modified", "unknown"] as const;
export type FlowState = (typeof flowStates)[number];

export function lifecycle(state = ""): FlowState {
  const value = state.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();
  if (/^(a supprimer|a retirer|obsolete|deprecie|archive|supprime|retire)$/.test(value)) return "retiring";
  if (/^(modifiee?|a modifier)$/.test(value)) return "modified";
  if (/^(future?|prevue?|a creer|en projet|projet|cible)$/.test(value)) return "future";
  if (/^(nouveau|nouvelle|nouveaux|nouvelles)$/.test(value)) return "future";
  if (/^(existant|actif|en production|en service|valide)$/.test(value)) return "existing";
  return taggedComponentState(state) ?? "unknown";
}
