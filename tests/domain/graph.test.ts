import { describe, expect, it } from "vitest";
import { buildGraph, neighborhood, reachableNeighborhood } from "../../src/flow-exploration/domain/graph";
import { componentId, exchangeKind } from "../../src/flow-exploration/domain/model";

const a = { name: "A", technicalName: "a" };
const b = { name: "B", technicalName: "b" };
const c = { name: "C", technicalName: "c" };
const d = { name: "D", technicalName: "d" };
const flow = (id: string, caller = a, callee = b, exchange = "S") => ({ id, name: id, caller, callee, exchange });

describe("component identity", () => {
  it("uses the technical identity, with a separate namespace for the name fallback", () => {
    expect(componentId({ name: "X", technicalName: " a " })).toBe("technical:a");
    expect(componentId({ name: " a ", technicalName: "" })).toBe("name:a");
    expect(() => componentId({ name: " ", technicalName: " " })).toThrow();
  });

  it.each([
    [" S ", "synchronous"],
    ["synchrone", "synchronous"],
    ["sync", "synchronous"],
    ["synchronous", "synchronous"],
    ["A", "asynchronous"],
    ["Asynchrone", "asynchronous"],
    ["async", "asynchronous"],
    ["asynchronous", "asynchronous"],
    ["", "unknown"],
    ["other", "unknown"],
  ])("normalizes exchange %s", (value, expected) => {
    expect(exchangeKind(value)).toBe(expected);
  });
});

describe("dependency graph", () => {
  const graph = buildGraph([flow("ab"), flow("ab2"), flow("bc", b, c), flow("ca", c, a), flow("da", d, a)]);

  it("preserves directed parallel flows and distinct technical identities", () => {
    expect(graph.components).toHaveLength(4);
    expect(graph.flows).toHaveLength(5);
    expect(graph.flows[0]).toMatchObject({ source: "technical:a", target: "technical:b" });
    expect(buildGraph([flow("self", a, a)]).flows).toHaveLength(1);
    expect(buildGraph([])).toEqual({ components: [], flows: [] });
  });

  it("rejects duplicate or blank flow identifiers and missing endpoints", () => {
    expect(() => buildGraph([flow("x"), flow("x")])).toThrow();
    expect(() => buildGraph([flow(" ")])).toThrow();
    expect(() => buildGraph([flow("x", { name: "", technicalName: "" })])).toThrow();
  });

  it("finds incoming and outgoing neighborhoods independently", () => {
    const ids = (g: ReturnType<typeof neighborhood>) => g.components.map((component) => component.id);
    expect(ids(neighborhood(graph, "technical:a", 0, "both"))).toEqual(["technical:a"]);
    expect(ids(neighborhood(graph, "technical:a", 1, "outgoing"))).toEqual(["technical:a", "technical:b"]);
    expect(ids(neighborhood(graph, "technical:a", 1, "incoming"))).toEqual([
      "technical:a",
      "technical:c",
      "technical:d",
    ]);
    expect(ids(neighborhood(graph, "technical:a", 3, "outgoing"))).toEqual([
      "technical:a",
      "technical:b",
      "technical:c",
    ]);
    expect(ids(neighborhood(graph, "technical:a", 5, "both"))).toHaveLength(4);
  });

  it("rejects invalid depth or unknown root", () => {
    expect(() => neighborhood(graph, "technical:a", -1, "both")).toThrow(RangeError);
    expect(() => neighborhood(graph, "technical:a", 1.5, "both")).toThrow(RangeError);
    expect(() => neighborhood(graph, "missing", 1, "both")).toThrow();
  });
});

it("collects an entire caller chain past ten levels, deduplicating cycles and preserving direction", () => {
  const members = Array.from({ length: 18 }, (_, index) => ({
    name: "Synthetic " + index,
    technicalName: String(index),
  }));
  const edges = members.slice(0, -1).map((member, index) => flow("chain-" + index, member, members[index + 1]!));
  // The return edge creates a cycle without attaching anything beyond the selected chain.
  const graph = buildGraph([...edges, flow("return", members[12]!, members[4]!)]);
  expect(neighborhood(graph, "technical:17", 10, "incoming").components).toHaveLength(11);
  const all = reachableNeighborhood(graph, "technical:17", "incoming");
  expect(all.components).toHaveLength(18);
  expect(all.flows).toHaveLength(18);
  expect(reachableNeighborhood(graph, "technical:17", "outgoing").components).toHaveLength(1);
  expect(reachableNeighborhood(graph, "technical:0", "outgoing").components).toHaveLength(18);
});
