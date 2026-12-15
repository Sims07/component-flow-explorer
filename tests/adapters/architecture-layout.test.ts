import { defaultArchitectureGrid } from "../../src/flow-exploration/domain/architecture-rules";
import { expect, it } from "vitest";
import { zonedArchitectureLayout } from "../../src/flow-exploration/adapters/architecture-layout";
import type { ComponentKind } from "../../src/flow-exploration/domain/component-kind";
import type { RenderEdge, RenderNode } from "../../src/flow-exploration/ports/graph-renderer";

function node(id: string, kind: ComponentKind): RenderNode {
  return { id, kind, label: id, type: kind };
}

function edge(source: string, target: string): RenderEdge {
  return { id: `${source}-${target}`, source, target, label: "", exchange: "unknown", category: "" };
}

it("separates internal layers, DESIR and external SI without changing any graph link", () => {
  const nodes = [
    node("agent", "actor"),
    node("portail", "front"),
    node("service", "service"),
    node("ESB", "esb"),
    node("extérieur", "external-actor"),
    node("base", "database"),
  ];
  const edges = [edge("extérieur", "ESB"), edge("ESB", "service"), edge("service", "extérieur")];
  const before = JSON.stringify(edges);
  const { positions, lanes, zones } = zonedArchitectureLayout(nodes, edges);
  expect(zones.map(({ key }) => key)).toEqual(["internal", "boundary", "external"]);
  expect(lanes.map(({ label }) => label)).toEqual(["Acteurs", "Front", "API et services", "Données"]);
  const [inside, border, outside] = zones;
  for (const [id, zone] of [
    ["service", inside],
    ["ESB", border],
    ["extérieur", outside],
  ] as const) {
    expect(positions.get("n:" + id)!.x).toBeGreaterThan(zone!.left);
    expect(positions.get("n:" + id)!.x).toBeLessThan(zone!.right);
  }
  expect(positions.get("n:agent")!.y).toBeLessThan(positions.get("n:portail")!.y);
  expect(JSON.stringify(edges)).toBe(before);
  expect(zonedArchitectureLayout([...nodes].reverse(), [...edges].reverse()).positions).toEqual(positions);
});

it("places batch jobs beside services inside the SI without creating an empty column", () => {
  const service = node("api", "service");
  const jobs = Array.from({ length: 10 }, (_, i) => node("batch-" + i, "batch"));
  const esb = node("bus", "esb");
  const edges = [edge("batch-0", "api"), edge("api", "batch-1")];
  const nodes = [service, ...jobs, esb];
  const { positions, lanes, zones } = zonedArchitectureLayout(nodes, edges);
  expect(zones.map(({ key }) => key)).toEqual(["internal", "batch", "boundary"]);
  expect(lanes.map(({ label }) => label)).toEqual(["API et services"]);
  const [inside, batchZone, boundary] = zones;
  expect(batchZone!.right).toBe(inside!.right);
  expect(batchZone!.right).toBe(boundary!.left);
  const api = positions.get("n:api")!;
  expect(api.x).toBeLessThan(batchZone!.left);
  expect(positions.get("n:batch-0")!.y).toBe(api.y);
  for (const job of jobs) {
    const { x, y } = positions.get("n:" + job.id)!;
    expect(x).toBeGreaterThan(batchZone!.left);
    expect(x).toBeLessThan(batchZone!.right);
    expect(y).toBeLessThan(batchZone!.bottom);
  }
  expect(new Set(jobs.map(({ id }) => JSON.stringify(positions.get("n:" + id)))).size).toBe(jobs.length);
  expect(zonedArchitectureLayout([...nodes].reverse(), edges).positions).toEqual(positions);
  expect(zonedArchitectureLayout([service, esb], []).zones.map(({ key }) => key)).toEqual(["internal", "boundary"]);
  expect(zonedArchitectureLayout(jobs, []).zones.map(({ key }) => key)).toEqual(["internal", "batch"]);
});

it("places EIPs immediately above their real subscribed and published topics, ignoring parallel exchanges", () => {
  const nodes = [
    node("zzz-eip", "eip"),
    node("aaa-eip", "eip"),
    node("topic-a", "topic"),
    node("topic-z", "topic"),
    node("base", "database"),
  ];
  const links = [edge("topic-a", "zzz-eip"), edge("aaa-eip", "topic-z")];
  const layout = zonedArchitectureLayout(nodes, links);
  const points = (id: string) => layout.positions.get("n:" + id)!;
  expect(points("zzz-eip").x).toBeLessThan(points("aaa-eip").x);
  expect(points("zzz-eip").y).toBeLessThan(points("topic-a").y);
  expect(points("topic-z").y).toBeLessThan(points("base").y);
  expect(Math.abs(points("zzz-eip").x - points("topic-a").x)).toBeLessThanOrEqual(85);
  expect(zonedArchitectureLayout(nodes, [links[0]!, ...links]).positions).toEqual(layout.positions);
  expect(zonedArchitectureLayout(nodes, []).positions.get("n:zzz-eip")!.x).toBeGreaterThan(
    zonedArchitectureLayout(nodes, []).positions.get("n:aaa-eip")!.x,
  );
});

it("does not reserve empty bands, avoids overlap and keeps a bounded graph for large projections", () => {
  const nodes = [
    ...Array.from({ length: 360 }, (_, i) => node("svc-" + i, "service")),
    ...Array.from({ length: 18 }, (_, i) => node("eip-" + i, "eip")),
    ...Array.from({ length: 120 }, (_, i) => node("ext-" + i, "external-actor")),
  ];
  const { zones, positions } = zonedArchitectureLayout(nodes, [edge("eip-0", "removed")]);
  expect(zones.map(({ key }) => key)).toEqual(["internal", "external"]);
  expect(new Set([...positions.values()].map(({ x, y }) => x + ":" + y)).size).toBe(nodes.length);
  for (const { x, y } of positions.values()) expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
  expect(zonedArchitectureLayout([node("SI externe", "external-actor")], []).zones.map(({ key }) => key)).toEqual([
    "external",
  ]);
  expect(zonedArchitectureLayout([], []).zones).toEqual([]);
});

it("places matching components in the chosen cells while other nodes keep their default category", () => {
  const api = node("api", "service");
  const batch = node("batch", "batch");
  const bff = node("bff", "bff");
  const customized = { ...api, architecturePlacement: { row: 2, column: "boundary" } } as const;
  const nodes = [customized, batch, bff];
  const edges = [edge("api", "batch"), edge("bff", "api")];
  const { positions, lanes, zones } = zonedArchitectureLayout(nodes, edges);
  expect(lanes.map(({ label }) => label)).toEqual(["BFF", "API et services"]);
  expect(zones.map(({ key }) => key)).toEqual(["internal", "batch", "boundary"]);
  expect(positions.get("n:api")!.y).toBe(positions.get("n:bff")!.y);
  expect(positions.get("n:api")!.x).toBeGreaterThan(positions.get("n:batch")!.x);
  expect(positions.get("n:api")!.x).toBeLessThan(zones[2]!.right);
  expect(zonedArchitectureLayout([...nodes].reverse(), edges).positions).toEqual(positions);
});

it("inserts stable custom row and column coordinates and displays an unused custom column", () => {
  const rows = [...defaultArchitectureGrid.rows];
  rows.splice(1, 0, { id: 8, label: "Partenaires" });
  const columns = [...defaultArchitectureGrid.columns];
  columns.splice(1, 0, { id: "custom-1", label: "Périmètre partenaire" }, { id: "custom-2", label: "Zone en attente" });
  const actors = node("actor", "actor");
  const bff = node("bff", "bff");
  const special = { ...node("custom", "generic"), architecturePlacement: { row: 8, column: "custom-1" } } as const;
  const { lanes, zones, positions } = zonedArchitectureLayout([actors, bff, special], [], { rows, columns });
  expect(lanes.map(({ label }) => label)).toEqual(["Acteurs", "Partenaires", "BFF"]);
  expect(zones.map(({ key }) => key)).toEqual(["internal", "custom-1", "custom-2"]);
  expect(positions.get("n:custom")?.x).toBeGreaterThan(zones[1]!.left);
  expect(positions.get("n:custom")?.x).toBeLessThan(zones[1]!.right);
  expect(positions.get("n:custom")?.y).toBeGreaterThan(lanes[1]!.top);
  expect(positions.get("n:custom")?.y).toBeLessThan(lanes[1]!.bottom);
});
