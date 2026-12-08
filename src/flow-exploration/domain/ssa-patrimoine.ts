import type { Component, DependencyGraph, Flow } from "./model";

export interface SsaPatrimoineGroup {
  readonly id: string;
  readonly name: string;
  readonly missing: boolean;
  readonly memberIds: readonly string[];
  readonly internalFlows: readonly Flow[];
}

export interface SsaPatrimoineLink {
  readonly source: string;
  readonly target: string;
  readonly internal: boolean;
  readonly unclassified: boolean;
  /** Original SSA flows, including parallel exchanges and their stable identifiers. */
  readonly flows: readonly Flow[];
}

export interface SsaPatrimoineProjection {
  /** A flow-preserving graph for DSM and exact per-direction counting, including internal loops. */
  readonly graph: DependencyGraph;
  readonly groups: readonly SsaPatrimoineGroup[];
  readonly links: readonly SsaPatrimoineLink[];
  readonly internalFlowCount: number;
  readonly transverseFlowCount: number;
  readonly unclassifiedFlowCount: number;
}

const missingName = "Non renseigné";
const missingId = "patrimoine:missing";
const labels = new Intl.Collator("fr", { numeric: true });

function compare(left: string, right: string): number {
  return labels.compare(left, right) || (left < right ? -1 : left > right ? 1 : 0);
}

/** Aggregate by declared patrimoine, not by connectivity or inferred membership. */
export function aggregateSsaPatrimoines({
  graph,
  systems,
}: {
  readonly graph: DependencyGraph;
  readonly systems: readonly { readonly id: string; readonly patrimoine: string }[];
}): SsaPatrimoineProjection {
  const patrimoineFor = new Map(systems.map(({ id, patrimoine }) => [id, patrimoine.trim()]));
  const groups = new Map<
    string,
    { id: string; name: string; missing: boolean; memberIds: string[]; internalFlows: Flow[] }
  >();
  const groupFor = new Map<string, string>();

  for (const component of graph.components) {
    const patrimoine = patrimoineFor.get(component.id) ?? "";
    const id = patrimoine ? "patrimoine:declared:" + patrimoine : missingId;
    groupFor.set(component.id, id);
    let group = groups.get(id);
    if (!group) {
      // Keep a literal declaration independently selectable from the missing bucket.
      const name = patrimoine === missingName ? patrimoine + " (déclaré)" : patrimoine || missingName;
      group = { id, name, missing: !patrimoine, memberIds: [], internalFlows: [] };
      groups.set(id, group);
    }
    group.memberIds.push(component.id);
  }

  const links = new Map<
    string,
    Map<string, { source: string; target: string; internal: boolean; unclassified: boolean; flows: Flow[] }>
  >();
  const mappedFlows: Flow[] = [];
  let internalFlowCount = 0;
  let unclassifiedFlowCount = 0;
  for (const flow of [...graph.flows].sort((a, b) => compare(a.id, b.id))) {
    const source = groupFor.get(flow.source);
    const target = groupFor.get(flow.target);
    if (!source || !target) throw new Error("Un flux SSA référence un sous-système absent.");
    const unclassified = source === missingId || target === missingId;
    const internal = !unclassified && source === target;
    if (unclassified) unclassifiedFlowCount++;
    if (internal) {
      groups.get(source)?.internalFlows.push(flow);
      internalFlowCount++;
    }

    let targets = links.get(source);
    if (!targets) {
      targets = new Map();
      links.set(source, targets);
    }
    let link = targets.get(target);
    if (!link) {
      link = { source, target, internal, unclassified, flows: [] };
      targets.set(target, link);
    }
    link.flows.push(flow);
    mappedFlows.push({ ...flow, source, target });
  }

  const orderedGroups = [...groups.values()].sort(
    (a, b) => Number(a.missing) - Number(b.missing) || compare(a.name, b.name) || compare(a.id, b.id),
  );
  for (const group of orderedGroups) group.memberIds.sort(compare);
  const components: Component[] = orderedGroups.map(({ id, name }) => ({ id, name, technicalName: "" }));
  const orderedLinks = [...links.values()]
    .flatMap((targets) => [...targets.values()])
    .sort((a, b) => compare(a.source, b.source) || compare(a.target, b.target));
  return {
    graph: { components, flows: mappedFlows },
    groups: orderedGroups,
    links: orderedLinks,
    internalFlowCount,
    transverseFlowCount: mappedFlows.length - internalFlowCount - unclassifiedFlowCount,
    unclassifiedFlowCount,
  };
}
