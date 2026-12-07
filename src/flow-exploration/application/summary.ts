import type { DependencyGraph } from "../domain/model";

export interface GraphSummary {
  readonly components: number;
  readonly flows: number;
  readonly synchronous: number;
  readonly asynchronous: number;
  readonly unknown: number;
}

export function summarize(graph: DependencyGraph): GraphSummary {
  return {
    components: graph.components.length,
    flows: graph.flows.length,
    synchronous: graph.flows.filter((flow) => flow.exchange === "synchronous").length,
    asynchronous: graph.flows.filter((flow) => flow.exchange === "asynchronous").length,
    unknown: graph.flows.filter((flow) => flow.exchange === "unknown").length,
  };
}
