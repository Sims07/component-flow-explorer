export type ExchangeKind = "synchronous" | "asynchronous" | "unknown";

export interface Endpoint {
  readonly name: string;
  readonly technicalName: string;
}

export interface Component extends Endpoint {
  readonly id: string;
}

export interface FlowInput {
  readonly id: string;
  readonly name: string;
  readonly caller: Endpoint;
  readonly callee: Endpoint;
  readonly exchange: string;
}

export interface Flow {
  readonly id: string;
  readonly name: string;
  readonly source: string;
  readonly target: string;
  readonly exchange: ExchangeKind;
}

export interface DependencyGraph {
  readonly components: readonly Component[];
  readonly flows: readonly Flow[];
}

export function componentId(endpoint: Endpoint): string {
  const technical = endpoint.technicalName.trim();
  const name = endpoint.name.trim();
  if (technical) return "technical:" + technical;
  if (name) return "name:" + name;
  throw new Error("Component identity is missing.");
}

export function exchangeKind(value: string): ExchangeKind {
  switch (value.trim().toLowerCase()) {
    case "s":
    case "synchrone":
    case "sync":
    case "synchronous":
      return "synchronous";
    case "a":
    case "asynchrone":
    case "async":
    case "asynchronous":
      return "asynchronous";
    default:
      return "unknown";
  }
}
