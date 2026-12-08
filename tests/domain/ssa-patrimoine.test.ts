import { expect, it } from "vitest";
import { matrixData } from "../../src/flow-exploration/domain/matrix";
import type { Component, DependencyGraph, Flow } from "../../src/flow-exploration/domain/model";
import { aggregateSsaPatrimoines } from "../../src/flow-exploration/domain/ssa-patrimoine";
import { analyzeTopology } from "../../src/flow-exploration/domain/topology";

const systems = [
  { id: "a1", patrimoine: " Dossiers " },
  { id: "a2", patrimoine: "Dossiers" },
  { id: "a3", patrimoine: "Dossiers" }, // Isolated but explicitly declared in the same patrimoine.
  { id: "b1", patrimoine: "Référentiels" },
  { id: "none", patrimoine: "  " },
  { id: "literal", patrimoine: "Non renseigné" },
];

const fixture: DependencyGraph = {
  components: systems.map(({ id }): Component => ({ id, name: "SSA " + id, technicalName: id })),
  flows: [
    { id: "flow-2", name: "Demande", source: "a1", target: "b1", exchange: "unknown" },
    { id: "flow-10", name: "Demande", source: "a1", target: "b1", exchange: "unknown" },
    { id: "flow-3", name: "Retour", source: "b1", target: "a2", exchange: "unknown" },
    { id: "flow-4", name: "Interne", source: "a1", target: "a2", exchange: "unknown" },
    { id: "flow-5", name: "Boucle", source: "a2", target: "a2", exchange: "unknown" },
    { id: "flow-6", name: "Indéterminé", source: "literal", target: "none", exchange: "unknown" },
  ],
};

it("uses the declared patrimoine, preserving isolated systems and distinguishing the missing bucket", () => {
  const projection = aggregateSsaPatrimoines({ graph: fixture, systems });
  expect(projection.groups.map(({ name, memberIds, missing }) => ({ name, memberIds, missing }))).toEqual([
    { name: "Dossiers", memberIds: ["a1", "a2", "a3"], missing: false },
    { name: "Non renseigné (déclaré)", memberIds: ["literal"], missing: false },
    { name: "Référentiels", memberIds: ["b1"], missing: false },
    { name: "Non renseigné", memberIds: ["none"], missing: true },
  ]);
  const [declared, missing] = projection.groups.filter((group) => group.name.startsWith("Non renseigné"));
  expect(declared?.id).not.toBe(missing?.id);
  expect(projection.links.find(({ source }) => source === declared?.id)).toMatchObject({
    target: missing?.id,
    internal: false,
    unclassified: true,
  });
});

it("counts internal and transverse flows exactly once, grouping reciprocal and parallel flows by directed link", () => {
  const projection = aggregateSsaPatrimoines({ graph: fixture, systems });
  const a = projection.groups.find(({ name }) => name === "Dossiers")!;
  const b = projection.groups.find(({ name }) => name === "Référentiels")!;
  const forward = projection.links.find(({ source, target }) => source === a.id && target === b.id);
  const reverse = projection.links.find(({ source, target }) => source === b.id && target === a.id);
  const internal = projection.links.find(({ source, target }) => source === a.id && target === a.id);
  expect(projection.internalFlowCount).toBe(2);
  expect(projection.transverseFlowCount).toBe(3);
  expect(projection.unclassifiedFlowCount).toBe(1);
  expect(forward?.internal).toBe(false);
  expect(forward?.flows.map(({ id }) => id)).toEqual(["flow-2", "flow-10"]);
  expect(reverse?.flows.map(({ source, target }) => [source, target])).toEqual([["b1", "a2"]]);
  expect(internal?.internal).toBe(true);
  expect(internal?.flows).toEqual(a.internalFlows);
  expect(a.internalFlows.map(({ id }) => id)).toEqual(["flow-4", "flow-5"]);
  expect(projection.links.flatMap(({ flows }) => flows).sort(byId)).toEqual([...fixture.flows].sort(byId));

  const dsm = matrixData(projection.graph, analyzeTopology(projection.graph), false, "all", "name");
  expect(dsm.total).toBe(6);
  expect(
    dsm.rows
      .get(a.id)
      ?.get(b.id)
      ?.map(({ id }) => id),
  ).toEqual(["flow-2", "flow-10"]);
  expect(dsm.rows.get(a.id)?.get(a.id)).toHaveLength(2);
  expect(dsm.rows.get(b.id)?.get(a.id)).toHaveLength(1);
});

function byId(a: Flow, b: Flow): number {
  return a.id.localeCompare(b.id);
}

it("is deterministic and uses only the components and exchanges included in the projection", () => {
  const result = aggregateSsaPatrimoines({ graph: fixture, systems });
  const reversed = aggregateSsaPatrimoines({
    graph: { components: [...fixture.components].reverse(), flows: [...fixture.flows].reverse() },
    systems: [...systems].reverse(),
  });
  expect(reversed).toEqual(result);
  const filtered = aggregateSsaPatrimoines({
    graph: {
      components: fixture.components.filter(({ id }) => id === "a1" || id === "b1"),
      flows: fixture.flows.filter(({ id }) => id === "flow-10"),
    },
    systems,
  });
  expect(filtered.groups.flatMap(({ memberIds }) => memberIds)).toEqual(["a1", "b1"]);
  expect(filtered.internalFlowCount).toBe(0);
  expect(filtered.transverseFlowCount).toBe(1);
  expect(filtered.links[0]?.flows[0]).toBe(fixture.flows[1]);
  expect(aggregateSsaPatrimoines({ graph: { components: [], flows: [] }, systems }).groups).toEqual([]);
});

it("does not silently drop flows referencing a missing SSA in an inconsistent projection", () => {
  expect(() => aggregateSsaPatrimoines({ graph: { components: [], flows: fixture.flows }, systems })).toThrow(
    "Un flux SSA référence un sous-système absent.",
  );
});

it("keeps the blank-to-blank DSM diagonal without claiming an internal exchange", () => {
  const graph: DependencyGraph = {
    components: fixture.components.filter(({ id }) => id === "none"),
    flows: [{ id: "flow-loop", name: "Sans rattachement", source: "none", target: "none", exchange: "unknown" }],
  };
  const projection = aggregateSsaPatrimoines({ graph, systems });
  expect(projection.groups[0]?.internalFlows).toEqual([]);
  expect(projection.links[0]).toMatchObject({ internal: false, unclassified: true });
  expect(projection.graph.flows).toHaveLength(1);
  expect(projection.internalFlowCount).toBe(0);
  expect(projection.transverseFlowCount).toBe(0);
  expect(projection.unclassifiedFlowCount).toBe(1);
});
