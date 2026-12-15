import { classifyComponent, type ComponentOverride } from "./component-kind";
import { lineageCoKey, lineageNameKey, type LineageDataset } from "./lineage";
import type { Component, DependencyGraph, Flow } from "./model";

export const businessComponentLimit = 60;
export type BusinessMode = "patrimoine" | "ssa";
export type BusinessGroupKind = BusinessMode | "neutral";
export interface BusinessGroup {
  readonly id: string;
  readonly label: string;
  readonly kind: BusinessGroupKind;
}
export interface BusinessSystem extends BusinessGroup {
  readonly kind: "ssa";
  readonly lineageId: string;
  readonly patrimoine: BusinessGroup;
}
export type BusinessPlacement = { readonly system: BusinessSystem } | { readonly bucket: BusinessGroup };

const external: BusinessGroup = { id: "business:external", label: "SI externes", kind: "neutral" };
const unknown: BusinessGroup = { id: "business:unknown", label: "Sans rattachement", kind: "neutral" };
const ambiguous: BusinessGroup = { id: "business:ambiguous", label: "Rattachements ambigus", kind: "neutral" };

export function indexBusinessLineage(lineage: LineageDataset) {
  const systems = new Map<string, BusinessSystem>();
  const components = new Map<string, Set<BusinessSystem>>();
  const groups = new Map<string, Set<BusinessSystem>>();
  const insert = (index: Map<string, Set<BusinessSystem>>, key: string, value: BusinessSystem) => {
    if (!key) return;
    if (!index.has(key)) index.set(key, new Set());
    index.get(key)?.add(value);
  };
  for (const row of lineage.rows) {
    let system = systems.get(row.ssaId);
    if (!system) {
      system = {
        id: "business:ssa:" + row.ssaId,
        label: row.ssaName.replace(/^\s*ssa\s*[-–—]{2}\s*/iu, ""),
        kind: "ssa",
        lineageId: row.ssaId,
        patrimoine: {
          id: "business:patrimoine:" + lineageNameKey(row.patrimoine),
          label: row.patrimoine || "Patrimoine non renseigné",
          kind: "patrimoine",
        },
      };
      systems.set(row.ssaId, system);
    }
    insert(components, lineageNameKey(row.clName), system);
    insert(groups, lineageCoKey(row.coName), system);
  }
  return (node: Component, override?: ComponentOverride): BusinessPlacement => {
    if (classifyComponent(node, override) === "external-actor") return { bucket: external };
    const candidates = new Set<BusinessSystem>();
    for (const name of [node.name, node.technicalName]) {
      for (const candidate of components.get(lineageNameKey(name)) ?? []) candidates.add(candidate);
      for (const candidate of groups.get(lineageCoKey(name)) ?? []) candidates.add(candidate);
    }
    if (candidates.size > 1) return { bucket: ambiguous };
    const [system] = candidates;
    return system ? { system } : { bucket: unknown };
  };
}

export interface BusinessCluster extends BusinessGroup {
  readonly members: readonly Component[];
  readonly systems: readonly BusinessSystem[];
  readonly internal: readonly Flow[];
}
export interface BusinessLink {
  readonly id: string;
  readonly source: string;
  readonly target: string;
  readonly flows: readonly Flow[];
}
type Placements = ReadonlyMap<string, BusinessPlacement>;

function aggregate(source: string, target: string, flow: Flow, links: Map<string, BusinessLink & { flows: Flow[] }>) {
  const id = "business:link:" + JSON.stringify([source, target]);
  if (!links.has(id)) links.set(id, { id, source, target, flows: [] });
  links.get(id)?.flows.push(flow);
}

/** Aggregate real technical exchanges once by directed pair. No relationships are inferred from lineage. */
export function businessOverview(graph: DependencyGraph, placements: Placements, mode: BusinessMode, scope = "") {
  const clusters = new Map<
    string,
    BusinessGroup & { members: Component[]; systems: Map<string, BusinessSystem>; internal: Flow[] }
  >();
  const byComponent = new Map<string, string>();
  for (const node of graph.components) {
    const placement = placements.get(node.id);
    const system = placement && "system" in placement ? placement.system : null;
    const group = system
      ? mode === "patrimoine" || (scope && system.patrimoine.id !== scope)
        ? system.patrimoine
        : system
      : placement && "bucket" in placement
        ? placement.bucket
        : unknown;
    if (!clusters.has(group.id)) clusters.set(group.id, { ...group, members: [], systems: new Map(), internal: [] });
    const target = clusters.get(group.id);
    target?.members.push(node);
    if (system) target?.systems.set(system.id, system);
    byComponent.set(node.id, group.id);
  }
  const inScope = new Set(
    mode === "ssa" && scope
      ? [...clusters.values()]
          .filter((cluster) => cluster.kind === "ssa" && cluster.systems.get(cluster.id)?.patrimoine.id === scope)
          .map(({ id }) => id)
      : clusters.keys(),
  );
  const visible = new Set(inScope);
  const links = new Map<string, BusinessLink & { flows: Flow[] }>();
  for (const flow of graph.flows) {
    const source = byComponent.get(flow.source);
    const target = byComponent.get(flow.target);
    if (!source || !target || (!inScope.has(source) && !inScope.has(target))) continue;
    if (source === target) clusters.get(source)?.internal.push(flow);
    else {
      aggregate(source, target, flow, links);
      visible.add(source);
      visible.add(target);
    }
  }
  return {
    clusters: [...clusters.values()]
      .filter(({ id }) => visible.has(id))
      .map<BusinessCluster>(({ systems, ...cluster }) => ({ ...cluster, systems: [...systems.values()] })),
    links: [...links.values()] as readonly BusinessLink[],
  };
}

/** A drill-down draws only the selected bucket and its incident links to collapsed groups. */
export function businessDetail(graph: DependencyGraph, placements: Placements, groupId: string, focus: string) {
  const groups = new Map<string, BusinessGroup>();
  const members = new Set<string>();
  for (const [id, placement] of placements) {
    const current = "system" in placement ? placement.system : placement.bucket;
    if (current.id === groupId) members.add(id);
    else groups.set(id, "system" in placement ? placement.system.patrimoine : placement.bucket);
  }
  const visible = new Set(focus && members.has(focus) ? [focus] : members);
  if (focus && members.has(focus)) {
    const neighbors = new Set<string>();
    for (const flow of graph.flows) {
      if (flow.source === focus && members.has(flow.target)) neighbors.add(flow.target);
      if (flow.target === focus && members.has(flow.source)) neighbors.add(flow.source);
    }
    neighbors.delete(focus);
    for (const id of [...neighbors].sort().slice(0, businessComponentLimit - 1)) visible.add(id);
  }
  const outside = new Map<string, BusinessGroup>();
  const links = new Map<string, BusinessLink & { flows: Flow[] }>();
  const flows: Flow[] = [];
  for (const flow of graph.flows) {
    const from = visible.has(flow.source);
    const to = visible.has(flow.target);
    if (from && to) flows.push(flow);
    else if (from || to) {
      const group = groups.get(from ? flow.target : flow.source);
      if (!group || group.id === groupId) continue;
      outside.set(group.id, group);
      aggregate(from ? flow.source : group.id, to ? flow.target : group.id, flow, links);
    }
  }
  return {
    graph: { components: graph.components.filter(({ id }) => visible.has(id)), flows },
    total: members.size,
    outside: [...outside.values()],
    links: [...links.values()] as readonly BusinessLink[],
  };
}
