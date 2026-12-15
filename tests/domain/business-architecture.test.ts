import { describe, expect, it } from "vitest";
import {
  businessDetail,
  businessOverview,
  indexBusinessLineage,
} from "../../src/flow-exploration/domain/business-architecture";
import { importLineageMatrix } from "../../src/flow-exploration/domain/lineage";
import type { Component, Flow } from "../../src/flow-exploration/domain/model";

const node = (name: string, technicalName = ""): Component => ({ id: name, name, technicalName });
const flow = (id: string, source: string, target: string): Flow => ({
  id,
  name: id,
  source,
  target,
  exchange: "synchronous",
});
const A = "Portail Atlas";
const B = "API Atlas";
const C = "API Boréal";
const D = "BDD Arpège";
const assign = indexBusinessLineage(
  importLineageMatrix([
    ["Composant Logiciel", "Nom court CO-- ou SSA--", "Nom SSA--", "Nom Patrimoine", "Id Hopex CL"],
    [A, "CO--Front", "SSA--Atlas", "Dossiers", "1"],
    [B, "CO--API", "Atlas", "Dossiers", "1"],
    [C, "CO--Lecture", "Boréal", "Archives", "2"],
    [D, "CO--Arpège", "Arpège", "Dossiers", "3"],
    ["CL partagé", "", "Atlas", "Dossiers", "4"],
    ["CL partagé", "", "Boréal", "Archives", "5"],
  ]),
);
const graph = {
  components: [A, B, C, D].map((name) => node(name)),
  flows: [
    flow("interne", A, B),
    flow("lecture", B, C),
    flow("écriture", B, C),
    flow("retour", C, B),
    flow("donnée", D, B),
  ],
};
const assignments = new Map(graph.components.map((component) => [component.id, assign(component)]));

describe("business grouping from the technical graph and name-based lineage", () => {
  it("matches case, whitespace, and CO prefixes; does not use imported IDs or guess contested names", () => {
    expect(assign(node(" API   ATLAS "))).toMatchObject({ system: { label: "Atlas" } });
    expect(assign(node("CO-- lecture"))).toMatchObject({ system: { label: "Boréal" } });
    expect(assign(node("nom absent", "BDD Arpège"))).toMatchObject({ system: { label: "Arpège" } });
    expect(assign(node("CL partagé"))).toMatchObject({ bucket: { label: "Rattachements ambigus" } });
    expect(assign(node(A, C))).toMatchObject({ bucket: { label: "Rattachements ambigus" } });
    expect(assign(node("1"))).toMatchObject({ bucket: { label: "Sans rattachement" } });
    expect(assign(node("Ext_SI Miroir"))).toMatchObject({ bucket: { label: "SI externes" } });
  });

  it("keeps direction, parallel exchanges and internal flows; collapses groups outside the selected patrimoine", () => {
    const overview = businessOverview(graph, assignments, "patrimoine");
    expect(overview.clusters).toHaveLength(2);
    const dossiers = overview.clusters.find(({ label }) => label === "Dossiers");
    expect(dossiers?.members).toHaveLength(3);
    expect(dossiers?.systems.map(({ label }) => label)).toEqual(["Atlas", "Arpège"]);
    expect(dossiers?.internal.map(({ id }) => id)).toEqual(["interne", "donnée"]);
    expect(overview.links.map(({ flows }) => flows.map(({ id }) => id))).toEqual([["lecture", "écriture"], ["retour"]]);
    const scope = businessOverview(graph, assignments, "ssa", dossiers?.id);
    expect(scope.clusters.map(({ label }) => label)).toEqual(["Atlas", "Archives", "Arpège"]);
    expect(scope.links.map(({ flows }) => flows.length)).toEqual([2, 1, 1]);
  });

  it("only draws local components on drill-down and preserves incident links to collapsed groups", () => {
    const overview = businessOverview(graph, assignments, "ssa");
    const id = overview.clusters.find(({ label }) => label === "Atlas")?.id ?? "";
    const detail = businessDetail(graph, assignments, id, B);
    expect(detail.graph.components.map(({ name }) => name)).toEqual([A, B]);
    expect(detail.graph.flows.map(({ id }) => id)).toEqual(["interne"]);
    expect(detail.outside.map(({ label }) => label)).toEqual(["Archives", "Dossiers"]);
    expect(detail.links.map(({ flows }) => flows.length)).toEqual([2, 1, 1]);
  });

  it("projects a dense import without creating component nodes in the grouped overview or inventing flows", () => {
    const names = Array.from({ length: 426 }, (_, i) => "Service " + i);
    const data = importLineageMatrix([
      ["Composant Logiciel", "Nom SSA--", "Nom Patrimoine"],
      ...names.map((name, i) => [name, "SSA " + Math.floor(i / 30), "Patrimoine " + Math.floor(i / 120)]),
    ]);
    const graph = {
      components: names.map((name) => node(name)),
      flows: Array.from({ length: 889 }, (_, i) =>
        flow("F" + i, names[i % names.length]!, names[(i * 17 + 100) % names.length]!),
      ),
    };
    const placement = indexBusinessLineage(data);
    const result = businessOverview(
      graph,
      new Map(graph.components.map((component) => [component.id, placement(component)])),
      "patrimoine",
    );
    expect(result.clusters).toHaveLength(4);
    expect(result.clusters.reduce((sum, group) => sum + group.members.length, 0)).toBe(426);
    expect(
      result.clusters.reduce((sum, group) => sum + group.internal.length, 0) +
        result.links.reduce((sum, link) => sum + link.flows.length, 0),
    ).toBe(889);
  });
});

it("bounds the visible focus even when one technical component is a hub", () => {
  const members = Array.from({ length: 100 }, (_, i) => node("Service " + i));
  const resolve = indexBusinessLineage(
    importLineageMatrix([["Composant Logiciel", "Nom SSA--"], ...members.map(({ name }) => [name, "Hub SSA"])]),
  );
  const placements = new Map(members.map((member) => [member.id, resolve(member)]));
  const edges = members.slice(1).map(({ id }) => flow("flux " + id, "Service 0", id));
  const placement = resolve(members[0]!);
  expect(placement).toHaveProperty("system");
  if ("system" in placement) {
    const detail = businessDetail({ components: members, flows: edges }, placements, placement.system.id, "Service 0");
    expect(detail.graph.components).toHaveLength(60);
    expect(detail.graph.flows).toHaveLength(59);
    expect(detail.total).toBe(100);
  }
});
